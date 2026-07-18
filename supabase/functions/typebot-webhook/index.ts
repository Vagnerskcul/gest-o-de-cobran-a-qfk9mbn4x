import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseClient = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
    )

    const payload = await req.json()

    let actionId = payload.actionId || payload.retryActionId
    if (!actionId) throw new Error('actionId is required')

    // 1. Get the action details
    const { data: acao, error: acaoError } = await supabaseClient
      .from('acoes_carteira')
      .select('*')
      .eq('id', actionId)
      .single()

    if (acaoError || !acao) throw new Error('Ação não encontrada')

    await supabaseClient
      .from('acoes_carteira')
      .update({ status: 'Em Andamento' })
      .eq('id', actionId)

    // 2. Fetch associated parcelas
    const { data: acaoDebitos } = await supabaseClient
      .from('acao_debitos')
      .select('debito_id')
      .eq('acao_id', actionId)

    if (!acaoDebitos || acaoDebitos.length === 0) {
      await supabaseClient.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actionId)
      return new Response(JSON.stringify({ success: true, message: 'Nenhum débito associado' }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const parcelasIds = acaoDebitos.map((ad: any) => ad.debito_id)

    // 3. Fetch guias and relationships
    const { data: debitos } = await supabaseClient
      .from('Debitos')
      .select('IdParcela, IdGuia, IdOrigem, IdDevedor')
      .in('IdParcela', parcelasIds)

    if (!debitos) throw new Error('Falha ao recuperar débitos')

    const guiasMap = new Map<
      number,
      { IdGuia: number; parcelas: number[]; IdOrigem: number | null; IdDevedor: number | null }
    >()
    for (const d of debitos) {
      if (!guiasMap.has(d.IdGuia)) {
        guiasMap.set(d.IdGuia, {
          IdGuia: d.IdGuia,
          parcelas: [],
          IdOrigem: d.IdOrigem,
          IdDevedor: d.IdDevedor,
        })
      }
      guiasMap.get(d.IdGuia)!.parcelas.push(d.IdParcela)
    }

    const guias = Array.from(guiasMap.values())
    const disparosToInsert = []

    // 4. Process each Guide to identify taxpayer and queue disparos
    for (const guia of guias) {
      let taxpayers: number[] = []

      if (payload.isManual && payload.contribuinteCrc) {
        taxpayers = [payload.contribuinteCrc]
      } else {
        if (payload.destinatario === 'principal' || !payload.destinatario) {
          if (guia.IdOrigem) {
            const { data: fisicos } = await supabaseClient
              .from('Fisico_outros')
              .select('Crc, EhPrincipal')
              .eq('IdFisico', guia.IdOrigem)
              .is('DtSaida', null)

            if (fisicos && fisicos.length > 0) {
              const princ = fisicos.find(
                (f: any) =>
                  f.EhPrincipal === 'S' || f.EhPrincipal === 'Sim' || f.EhPrincipal === 'SIM',
              )
              if (princ && princ.Crc) taxpayers.push(princ.Crc)
              else if (fisicos[0].Crc) taxpayers.push(fisicos[0].Crc)
            }
          }
          if (taxpayers.length === 0 && guia.IdDevedor) taxpayers.push(guia.IdDevedor)
        } else if (payload.destinatario === 'todos_ativos') {
          if (guia.IdOrigem) {
            const { data: fisicos } = await supabaseClient
              .from('Fisico_outros')
              .select('Crc')
              .eq('IdFisico', guia.IdOrigem)
              .is('DtSaida', null)
            if (fisicos) taxpayers = fisicos.map((f: any) => f.Crc).filter(Boolean)
          }
          if (taxpayers.length === 0 && guia.IdDevedor) taxpayers.push(guia.IdDevedor)
        } else if (payload.destinatario === 'todos_com_saida') {
          if (guia.IdOrigem) {
            const { data: fisicos } = await supabaseClient
              .from('Fisico_outros')
              .select('Crc')
              .eq('IdFisico', guia.IdOrigem)
            if (fisicos) taxpayers = fisicos.map((f: any) => f.Crc).filter(Boolean)
          }
          if (taxpayers.length === 0 && guia.IdDevedor) taxpayers.push(guia.IdDevedor)
        } else if (payload.destinatario === 'apenas_compromissarios') {
          if (guia.IdOrigem) {
            const { data: fisicos } = await supabaseClient
              .from('Fisico_outros')
              .select('Crc')
              .eq('IdFisico', guia.IdOrigem)
              .ilike('Identificacao', '%COMPROMISSARIO%')
            if (fisicos) taxpayers = fisicos.map((f: any) => f.Crc).filter(Boolean)
          }
        } else {
          if (guia.IdDevedor) taxpayers.push(guia.IdDevedor)
        }
      }

      // Deduplicate CRC
      taxpayers = [...new Set(taxpayers)]

      if (taxpayers.length === 0) {
        disparosToInsert.push({
          acao_id: actionId,
          debito_id: guia.parcelas[0],
          contribuinte_crc: null,
          telefone_destino: null,
          status: 'Erro',
          mensagem_erro: 'Contribuinte não localizado para esta Guia',
        })
        continue
      }

      for (const crc of taxpayers) {
        let contatosSelecionados: string[] = []

        if (payload.isManual && payload.contatosSelecionados && payload.contribuinteCrc === crc) {
          contatosSelecionados = payload.contatosSelecionados
        } else {
          const { data: contatos } = await supabaseClient
            .from('contatos')
            .select('valor, tipo')
            .eq('contribuinte_crc', crc)

          let availableContatos = contatos || []

          // Fallback to older Contribuintes columns if no contacts found
          if (availableContatos.length === 0) {
            const { data: contrib } = await supabaseClient
              .from('Contribuintes')
              .select('Telefones, Email')
              .eq('CRC', crc)
              .single()

            if (contrib) {
              if (acao.tipo_acao === 'Email' && contrib.Email) {
                availableContatos = contrib.Email.split(/[,;/]/).map((e: string) => ({
                  valor: e.trim(),
                  tipo: 'email',
                }))
              } else if (acao.tipo_acao !== 'Email' && contrib.Telefones) {
                availableContatos = contrib.Telefones.split(/[,;/]/).map((t: string) => ({
                  valor: t.trim(),
                  tipo: 'telefone_celular',
                }))
              }
            }
          }

          availableContatos = availableContatos.filter((c: any) => {
            if (acao.tipo_acao === 'Email') return c.tipo === 'email'
            return c.tipo !== 'email'
          })

          if (payload.filtroContatos && payload.filtroContatos !== 'todos') {
            availableContatos = availableContatos.filter((c: any) => {
              if (payload.filtroContatos === 'contribuinte')
                return ['telefone_celular', 'telefone_fixo', 'email'].includes(c.tipo)
              if (payload.filtroContatos === 'conjuge')
                return ['telefone_celular', 'telefone_fixo', 'email', 'celular_conjuge'].includes(
                  c.tipo,
                )
              return true
            })
          }

          contatosSelecionados = availableContatos.map((c: any) => c.valor).filter(Boolean)
        }

        if (contatosSelecionados.length === 0) {
          disparosToInsert.push({
            acao_id: actionId,
            debito_id: guia.parcelas[0],
            contribuinte_crc: crc,
            telefone_destino: null,
            status: acao.tipo_acao === 'Email' ? 'Sem_Email' : 'Sem_Telefone',
            mensagem_erro: `Nenhum ${acao.tipo_acao === 'Email' ? 'e-mail' : 'telefone'} encontrado para o contribuinte`,
          })
          continue
        }

        for (const contato of contatosSelecionados) {
          disparosToInsert.push({
            acao_id: actionId,
            debito_id: guia.parcelas[0],
            contribuinte_crc: crc,
            telefone_destino: contato,
            status: 'Enviado', // Automatically assuming sent as mock
            mensagem_erro: null,
            payload_enviado: {
              template_id: acao.template_id,
              to: contato,
              type: acao.tipo_acao,
              timestamp: new Date().toISOString(),
            },
          })
        }
      }
    }

    if (disparosToInsert.length > 0) {
      const chunkSize = 500
      for (let i = 0; i < disparosToInsert.length; i += chunkSize) {
        await supabaseClient.from('disparos_meta').insert(disparosToInsert.slice(i, i + chunkSize))
      }
    }

    await supabaseClient.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actionId)

    return new Response(JSON.stringify({ success: true, count: disparosToInsert.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (error: any) {
    console.error('Webhook error:', error)
    return new Response(JSON.stringify({ error: error.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
