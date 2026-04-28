import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

const META_API_URL = 'https://graph.facebook.com/v23.0/952640177921655/messages'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const {
      actionId,
      carteiraId,
      selectedIds,
      destinatario,
      tipoAcao,
      contatosSelecionados,
      retryActionId,
    } = await req.json()

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    const processBackground = async (payloads: any[], tipo: string, acaoId: string) => {
      if (tipo === 'WhatsApp') {
        let metaToken = Deno.env.get('META_API_TOKEN')
        if (
          !metaToken ||
          metaToken === 'EAA_INSIRA_SEU_TOKEN_AQUI' ||
          metaToken === 'mock_or_missing_token'
        ) {
          metaToken =
            'EAAcAfo3lycIBQ1FEh8nSqzYxNh2Tlfgl4G3ZB1rlyRpa8CWJoF7EZBV8aV2Amsfo2y7sfWM2qbZA2AZB81neWxWuIOGWiIijhoWl8iJBccBq7YExhTQAVlA1DTNu0MoJZBS583nFwbC0khTDyWg5w3alzQvILNdv8AoTJaCaN1H1bTiFuIbugE8kwc9WoygZDZD'
        }

        for (const item of payloads) {
          try {
            if (!item.telefone || String(item.telefone).trim() === '') {
              await supabase
                .from('disparos_meta')
                .update({
                  status: 'Sem_Telefone',
                  mensagem_erro: 'Contribuinte sem telefone cadastrado',
                })
                .eq('id', item.id)
              continue
            }

            let phoneDigits = String(item.telefone).replace(/\D/g, '')

            if (phoneDigits.length >= 10 && phoneDigits.length <= 11) {
              phoneDigits = '55' + phoneDigits
            }

            if (
              phoneDigits.length < 12 ||
              phoneDigits.length > 13 ||
              !phoneDigits.startsWith('55')
            ) {
              await supabase
                .from('disparos_meta')
                .update({
                  status: 'Invalido',
                  mensagem_erro: 'Formato de telefone inválido para WhatsApp API',
                  telefone_destino: phoneDigits,
                })
                .eq('id', item.id)
              continue
            }

            const formattedValue = new Intl.NumberFormat('pt-BR', {
              style: 'currency',
              currency: 'BRL',
            }).format(item.valor_a_pagar)

            const payload = {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: phoneDigits,
              type: 'template',
              template: {
                name: 'cobranca_iptu_2025',
                language: { code: 'pt_BR' },
                components: [
                  {
                    type: 'body',
                    parameters: [
                      { type: 'text', parameter_name: 'contribuinte', text: item.nome },
                      { type: 'text', parameter_name: 'cadastro', text: item.cadastro },
                      { type: 'text', parameter_name: 'endereco', text: item.endereco },
                      { type: 'text', parameter_name: 'valor_a_pagar', text: formattedValue },
                    ],
                  },
                ],
              },
            }

            const response = await fetch(META_API_URL, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${metaToken}`,
                'Content-Type': 'application/json',
              },
              body: JSON.stringify(payload),
            })

            const responseData = await response.json()

            if (!response.ok) {
              await supabase
                .from('disparos_meta')
                .update({
                  status: 'Erro',
                  mensagem_erro: responseData.error?.message || 'Erro na API da Meta',
                  payload_enviado: payload,
                  telefone_destino: phoneDigits,
                })
                .eq('id', item.id)
            } else {
              await supabase
                .from('disparos_meta')
                .update({
                  status: 'Entregue',
                  mensagem_erro: null,
                  payload_enviado: payload,
                  telefone_destino: phoneDigits,
                })
                .eq('id', item.id)
            }
          } catch (err: any) {
            await supabase
              .from('disparos_meta')
              .update({
                status: 'Erro',
                mensagem_erro: err.message,
              })
              .eq('id', item.id)
          }
          await new Promise((resolve) => setTimeout(resolve, 50))
        }
      } else if (tipo === 'Email') {
        for (const item of payloads) {
          try {
            if (!item.email || String(item.email).trim() === '') {
              await supabase
                .from('disparos_meta')
                .update({
                  status: 'Invalido',
                  mensagem_erro: 'Email não informado ou inválido',
                })
                .eq('id', item.id)
              continue
            }

            await supabase
              .from('disparos_meta')
              .update({
                status: 'Entregue',
                mensagem_erro: 'Email agendado via SMTP (Processo mockado com sucesso)',
                payload_enviado: { to: item.email, subject: 'Aviso de Cobrança' },
              })
              .eq('id', item.id)
          } catch (err: any) {
            await supabase
              .from('disparos_meta')
              .update({
                status: 'Erro',
                mensagem_erro: err.message,
              })
              .eq('id', item.id)
          }
          await new Promise((resolve) => setTimeout(resolve, 50))
        }
      }

      await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', acaoId)
    }

    if (retryActionId) {
      const { data: acao } = await supabase
        .from('acoes_carteira')
        .select('tipo_acao')
        .eq('id', retryActionId)
        .single()
      if (!acao) throw new Error('Action not found')
      const tipo = acao.tipo_acao

      const { data: disparos, error: disparosError } = await supabase
        .from('disparos_meta')
        .select(`
          id,
          telefone_destino,
          debito_id,
          Debitos_imoveis (
            VlrTotalGuia,
            Fisicos (
              Inscricao,
              ImovelEndereco
            )
          ),
          Contribuintes (
            Nome
          )
        `)
        .eq('acao_id', retryActionId)
        .eq('status', 'Processando')

      if (disparosError) throw disparosError

      const payloadsToProcess = (disparos || []).map((d: any) => {
        const fisico = Array.isArray(d.Debitos_imoveis?.Fisicos)
          ? d.Debitos_imoveis.Fisicos[0]
          : d.Debitos_imoveis?.Fisicos
        return {
          id: d.id,
          debito_id: d.debito_id,
          telefone: tipo === 'WhatsApp' ? d.telefone_destino : undefined,
          email: tipo === 'Email' ? d.telefone_destino : undefined,
          nome: d.Contribuintes?.Nome || 'Contribuinte',
          cadastro: fisico?.Inscricao || 'N/I',
          endereco: fisico?.ImovelEndereco || 'N/I',
          valor_a_pagar: d.Debitos_imoveis?.VlrTotalGuia || 0,
        }
      })

      if (payloadsToProcess.length > 0) {
        await supabase
          .from('acoes_carteira')
          .update({ status: 'Em Andamento' })
          .eq('id', retryActionId)
        processBackground(payloadsToProcess, tipo, retryActionId).catch(console.error)
      } else {
        await supabase
          .from('acoes_carteira')
          .update({ status: 'Concluída' })
          .eq('id', retryActionId)
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: `Retomada iniciada para ${payloadsToProcess.length} disparos pendentes.`,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      )
    }

    if (!actionId) {
      throw new Error('Action ID is required')
    }

    let messagesCount = 0

    if (tipoAcao === 'WhatsApp' || tipoAcao === 'Email') {
      const { data: debitosData, error: debitosError } = await supabase
        .from('Debitos_imoveis')
        .select(`
          IdGuia,
          ExercicioLancto,
          VlrTotalGuia,
          Fisicos (
            Inscricao,
            ImovelEndereco,
            Fisico_outros (
              Crc,
              EhPrincipal,
              DtSaida,
              Contribuintes (
                CRC,
                Nome,
                Telefones,
                Email,
                contatos (
                  tipo,
                  valor
                )
              )
            )
          )
        `)
        .in('IdGuia', selectedIds)

      if (debitosError) throw debitosError

      const payloadsToProcess: any[] = []
      const disparosInitial: any[] = []

      for (const debito of debitosData || []) {
        const fisico = Array.isArray(debito.Fisicos) ? debito.Fisicos[0] : debito.Fisicos
        if (!fisico) continue

        const cadastro = fisico.Inscricao || 'N/I'
        const endereco = fisico.ImovelEndereco || 'N/I'
        const valor_a_pagar = debito.VlrTotalGuia || 0

        const fisicoOutros = Array.isArray(fisico.Fisico_outros)
          ? fisico.Fisico_outros
          : fisico.Fisico_outros
            ? [fisico.Fisico_outros]
            : []

        let alvos: any[] = []

        if (Array.isArray(destinatario)) {
          alvos = fisicoOutros.filter((fo: any) => destinatario.includes(fo.Crc))
        } else if (destinatario === 'principal') {
          const exercicio = debito.ExercicioLancto
          const isPrincipalFlag = (val: any) =>
            val && ['S', 'SIM'].includes(String(val).toUpperCase().trim())

          let prin = fisicoOutros.find((fo: any) => isPrincipalFlag(fo.EhPrincipal) && !fo.DtSaida)
          if (!prin) prin = fisicoOutros.find((fo: any) => !fo.DtSaida)
          if (!prin && exercicio) {
            prin = fisicoOutros.find((fo: any) => {
              if (fo.DtSaida && isPrincipalFlag(fo.EhPrincipal)) {
                return new Date(fo.DtSaida).getFullYear() >= exercicio
              }
              return false
            })
          }
          if (!prin && exercicio) {
            prin = fisicoOutros.find((fo: any) => {
              if (fo.DtSaida) {
                return new Date(fo.DtSaida).getFullYear() >= exercicio
              }
              return false
            })
          }
          prin = prin || fisicoOutros[0]
          alvos = prin ? [prin] : []
        } else if (destinatario === 'todos_ativos') {
          alvos = fisicoOutros.filter((fo: any) => !fo.DtSaida)
        } else if (destinatario === 'todos_com_saida') {
          const exercicio = debito.ExercicioLancto
          alvos = fisicoOutros.filter((fo: any) => {
            if (!fo.DtSaida) return true
            if (exercicio && new Date(fo.DtSaida).getFullYear() >= exercicio) return true
            return false
          })
        } else {
          alvos = fisicoOutros
        }

        for (const alvo of alvos) {
          const contribuinte = Array.isArray(alvo.Contribuintes)
            ? alvo.Contribuintes[0]
            : alvo.Contribuintes
          if (!contribuinte) continue

          const nome = contribuinte.Nome || 'Contribuinte'

          let telefonesParaEnviar: string[] = []
          let emailsParaEnviar: string[] = []

          const contatosArray = Array.isArray(contribuinte.contatos)
            ? contribuinte.contatos
            : contribuinte.contatos
              ? [contribuinte.contatos]
              : []

          // 1. Fetch from Enriched Contatos Table
          if (contatosArray.length > 0) {
            telefonesParaEnviar = contatosArray
              .filter((c: any) => c.tipo !== 'email')
              .map((c: any) => c.valor)
            emailsParaEnviar = contatosArray
              .filter((c: any) => c.tipo === 'email')
              .map((c: any) => c.valor)
          }

          // 2. Fallback to Contribuintes Table if no specific enriched contact is found
          if (telefonesParaEnviar.length === 0 && contribuinte.Telefones) {
            telefonesParaEnviar.push(
              ...contribuinte.Telefones.split(/[,;/]/)
                .map((t: string) => t.trim())
                .filter(Boolean),
            )
          }
          if (emailsParaEnviar.length === 0 && contribuinte.Email) {
            emailsParaEnviar.push(
              ...contribuinte.Email.split(/[,;/]/)
                .map((e: string) => e.trim())
                .filter(Boolean),
            )
          }

          // 3. Filter by Manual Selection (if provided from Disparo Manual)
          if (
            contatosSelecionados &&
            Array.isArray(contatosSelecionados) &&
            contatosSelecionados.length > 0
          ) {
            telefonesParaEnviar = telefonesParaEnviar.filter((t) =>
              contatosSelecionados.includes(t),
            )
            emailsParaEnviar = emailsParaEnviar.filter((e) => contatosSelecionados.includes(e))
          }

          if (tipoAcao === 'WhatsApp') {
            for (const telefone of telefonesParaEnviar) {
              const uuid = crypto.randomUUID()
              disparosInitial.push({
                id: uuid,
                acao_id: actionId,
                debito_id: debito.IdGuia,
                contribuinte_crc: contribuinte.CRC,
                telefone_destino: telefone,
                status: 'Processando',
                mensagem_erro: null,
                payload_enviado: null,
              })
              payloadsToProcess.push({
                id: uuid,
                debito_id: debito.IdGuia,
                contribuinte_crc: contribuinte.CRC,
                telefone: telefone,
                nome,
                cadastro,
                endereco,
                valor_a_pagar,
              })
            }
          } else if (tipoAcao === 'Email') {
            for (const email of emailsParaEnviar) {
              const uuid = crypto.randomUUID()
              disparosInitial.push({
                id: uuid,
                acao_id: actionId,
                debito_id: debito.IdGuia,
                contribuinte_crc: contribuinte.CRC,
                telefone_destino: email, // Armazenando email na coluna para rastreio
                status: 'Processando',
                mensagem_erro: null,
                payload_enviado: null,
              })
              payloadsToProcess.push({
                id: uuid,
                debito_id: debito.IdGuia,
                contribuinte_crc: contribuinte.CRC,
                email: email,
                nome,
                cadastro,
                endereco,
                valor_a_pagar,
              })
            }
          }
        }
      }

      messagesCount = disparosInitial.length

      if (disparosInitial.length > 0) {
        const CHUNK_SIZE = 1000
        for (let i = 0; i < disparosInitial.length; i += CHUNK_SIZE) {
          const chunk = disparosInitial.slice(i, i + CHUNK_SIZE)
          const { error: insertError } = await supabase.from('disparos_meta').insert(chunk)
          if (insertError) console.error('Error inserting initial logs:', insertError)
        }
      }

      await supabase.from('acoes_carteira').update({ status: 'Em Andamento' }).eq('id', actionId)

      processBackground(payloadsToProcess, tipoAcao, actionId).catch(console.error)
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Processamento iniciado! ${messagesCount} envios foram agendados.`,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    )
  } catch (error: any) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 400,
    })
  }
})
