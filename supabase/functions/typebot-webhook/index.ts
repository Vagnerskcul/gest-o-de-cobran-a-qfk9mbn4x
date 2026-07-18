import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function formatPhone(phone: string): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 10 || digits.length === 11) {
    digits = '55' + digits
  }
  return digits
}

function resolveVariable(mapping: any, varName: string, debito: any): string {
  if (!mapping || !mapping[varName]) return ''
  const { table, column } = mapping[varName]

  let val: any = null

  if (table === 'Debitos') {
    val = debito[column]
  } else if (table === 'Contribuintes' && debito.Contribuintes) {
    val = debito.Contribuintes[column]
  } else if (table === 'Fisicos' && debito.Fisicos) {
    if (column === 'ImovelEndereco') {
      val = [
        debito.Fisicos.ImovelEndereco,
        debito.Fisicos.ImovelQuadra ? `Q. ${debito.Fisicos.ImovelQuadra}` : '',
        debito.Fisicos.ImovelLotes ? `L. ${debito.Fisicos.ImovelLotes}` : '',
      ]
        .filter(Boolean)
        .join(', ')
    } else {
      val = debito.Fisicos[column]
    }
  } else if (table === 'Tributos' && debito.Tributos) {
    val = debito.Tributos[column]
  }

  if (val == null) return ''

  let strVal = String(val).trim()

  if (
    [
      'VlrOriginal',
      'VlrJuros',
      'VlrMulta',
      'VlrCorrecao',
      'VlrHonorarios',
      'VlrTotalGuia',
      'VlrParcela',
    ].includes(column)
  ) {
    const num = Number(val)
    if (!isNaN(num)) {
      strVal = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num)
    }
  }

  strVal = strVal.replace(/\s+/g, ' ')

  return strVal
}

async function sendWhatsAppMessage(token: string, phoneId: string, payload: any) {
  if (!token || !phoneId) return { ok: false, error: 'Tokens não configurados' }
  try {
    const res = await fetch(`https://graph.facebook.com/v18.0/${phoneId}/messages`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (!res.ok) {
      return { ok: false, error: data.error?.message || `Erro ${res.status}`, metaData: data }
    }
    return { ok: true, metaData: data }
  } catch (err: any) {
    return { ok: false, error: err.message }
  }
}

function replaceVariables(text: string, mapping: any, debito: any): string {
  if (!text) return ''
  return text.replace(/\{\{\s*([\w-]+)\s*\}\}/g, (_, varName) => {
    return resolveVariable(mapping, varName, debito)
  })
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    const body = await req.json()
    const {
      actionId,
      carteiraId,
      selectedIds,
      tipoAcao,
      destinatario,
      filtroContatos,
      agrupamento,
      templateId,
      isManual,
      contribuinteCrc,
      contatosSelecionados,
      retryActionId,
      isTest,
      testDestination,
      testVariables,
    } = body

    if (isTest) {
      const { data: template, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('id', templateId)
        .single()
      if (error || !template) throw new Error('Template não encontrado')

      const testVars = testVariables || {}
      const testParameters = (template.variaveis || []).map((v: string) => ({
        type: 'text',
        parameter_name: v,
        text: String(testVars[v] || ''),
      }))

      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: formatPhone(String(testDestination || '')),
        type: 'template',
        template: {
          name: template.nome_meta,
          language: { code: 'pt_BR' },
          components: [
            {
              type: 'body',
              parameters: testParameters,
            },
          ],
        },
      }

      const WHATSAPP_API_TOKEN = Deno.env.get('WHATSAPP_API_TOKEN')
      const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

      if (!WHATSAPP_API_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
        await supabase.from('disparos_meta').insert({
          telefone_destino: formatPhone(testDestination),
          status: 'Teste',
          payload_enviado: payload,
          mensagem_erro: 'Simulação (Tokens não configurados)',
        })
        return new Response(
          JSON.stringify({
            success: true,
            message: 'Simulação de teste (tokens não configurados)',
            payload,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        )
      }

      try {
        const metaRes = await fetch(
          `https://graph.facebook.com/v18.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${WHATSAPP_API_TOKEN}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          },
        )

        const metaData = await metaRes.json()

        await supabase.from('disparos_meta').insert({
          telefone_destino: formatPhone(testDestination),
          status: metaRes.ok ? 'Teste_Enviado' : 'Teste_Erro',
          payload_enviado: payload,
          mensagem_erro: metaRes.ok ? null : JSON.stringify(metaData),
        })

        if (!metaRes.ok) {
          return new Response(
            JSON.stringify({
              success: false,
              error: metaData.error?.message || `Meta API Error (${metaRes.status})`,
              metaResponse: metaData,
              payload,
            }),
            {
              status: 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            },
          )
        }

        return new Response(
          JSON.stringify({
            success: true,
            message: 'Teste enviado com sucesso',
            payload,
            metaData,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        )
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message, payload }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    const actualActionId = actionId || retryActionId
    if (!actualActionId) throw new Error('Action ID is required')

    const { data: acao, error: acaoError } = await supabase
      .from('acoes_carteira')
      .select('*')
      .eq('id', actualActionId)
      .single()

    if (acaoError || !acao) throw new Error('Ação não encontrada')

    const tempId = templateId || acao.template_id
    if (!tempId) throw new Error('Template não definido')

    const channel = tipoAcao || acao.tipo_acao

    let template: any
    if (channel === 'WhatsApp') {
      const { data, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      if (error || !data) throw new Error('Template não encontrado')
      template = data
    } else if (channel === 'Email') {
      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      if (error || !data) throw new Error('Template não encontrado')
      template = data
    } else if (channel === 'SMS') {
      const { data, error } = await supabase
        .from('sms_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      if (error || !data) throw new Error('Template não encontrado')
      template = data
    } else {
      throw new Error(`Canal não suportado: ${channel}`)
    }

    if (!template) throw new Error('Template não encontrado')

    const mapping = template.mapeamento_variaveis || {}
    const variables = template.variaveis || []

    let parcelasToProcess: (number | string)[] = Array.isArray(selectedIds) ? selectedIds : []
    if (retryActionId && parcelasToProcess.length === 0) {
      const { data: acaoDebitos, error: adError } = await supabase
        .from('acao_debitos')
        .select('debito_id')
        .eq('acao_id', retryActionId)

      if (adError) throw new Error('Erro ao buscar débitos da ação: ' + adError.message)
      if (acaoDebitos) {
        parcelasToProcess = acaoDebitos.map((ad: any) => ad.debito_id)
      }
    }

    const WHATSAPP_API_TOKEN = Deno.env.get('WHATSAPP_API_TOKEN')
    const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

    if (!parcelasToProcess || parcelasToProcess.length === 0) {
      await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)
      return new Response(
        JSON.stringify({ success: true, processed: 0, message: 'Nenhuma parcela para processar' }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const numericIds = parcelasToProcess
      .map((id: any) => (typeof id === 'number' ? id : parseInt(String(id), 10)))
      .filter((id: number) => !isNaN(id))

    if (numericIds.length === 0) {
      await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)
      return new Response(
        JSON.stringify({ success: true, processed: 0, message: 'Nenhum ID válido para processar' }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const CHUNK = 500
    const allDebitos: any[] = []
    const allContribuintes: any[] = []
    const allFisicos: any[] = []
    const allTributos: any[] = []

    for (let i = 0; i < numericIds.length; i += CHUNK) {
      const chunk = numericIds.slice(i, i + CHUNK)

      const { data: debitosChunk, error: debitosError } = await supabase
        .from('Debitos')
        .select('*')
        .in('IdParcela', chunk)

      if (debitosError) {
        throw new Error('Erro ao buscar débitos: ' + debitosError.message)
      }

      if (debitosChunk && debitosChunk.length > 0) {
        allDebitos.push(...debitosChunk)

        const crcSet = new Set<number>()
        const fisicoSet = new Set<number>()
        const tributoSet = new Set<number>()

        for (const d of debitosChunk) {
          if (d.IdDevedor != null) crcSet.add(d.IdDevedor)
          if (d.IdOrigem != null) fisicoSet.add(d.IdOrigem)
          if (d.CodTributo != null) tributoSet.add(d.CodTributo)
        }

        const crcs = Array.from(crcSet)
        const fisicos = Array.from(fisicoSet)
        const tributos = Array.from(tributoSet)

        if (crcs.length > 0) {
          const { data: contribs } = await supabase
            .from('Contribuintes')
            .select('*')
            .in('CRC', crcs)
          if (contribs) allContribuintes.push(...contribs)
        }

        if (fisicos.length > 0) {
          const { data: fis } = await supabase.from('Fisicos').select('*').in('IdFisico', fisicos)
          if (fis) allFisicos.push(...fis)
        }

        if (tributos.length > 0) {
          const { data: tribs } = await supabase
            .from('Tributos')
            .select('*')
            .in('IdTributo', tributos)
          if (tribs) allTributos.push(...tribs)
        }
      }
    }

    const contribuinteMap = new Map<number, any>()
    for (const c of allContribuintes) contribuinteMap.set(c.CRC, c)

    const fisicoMap = new Map<number, any>()
    for (const f of allFisicos) fisicoMap.set(f.IdFisico, f)

    const tributoMap = new Map<number, any>()
    for (const t of allTributos) tributoMap.set(t.IdTributo, t)

    const debitos = allDebitos.map((d) => ({
      ...d,
      Contribuintes: d.IdDevedor != null ? contribuinteMap.get(d.IdDevedor) || null : null,
      Fisicos: d.IdOrigem != null ? fisicoMap.get(d.IdOrigem) || null : null,
      Tributos: d.CodTributo != null ? tributoMap.get(d.CodTributo) || null : null,
    }))

    if (debitos.length === 0) {
      await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)
      return new Response(
        JSON.stringify({ success: true, processed: 0, message: 'Nenhum débito encontrado' }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const disparosToInsert: any[] = []
    const dispatchTasks: (() => Promise<void>)[] = []

    const processDestino = (debito: any, destino: string) => {
      let payload: any = {}
      let isValid = true
      let errorMsg = ''

      if (channel === 'WhatsApp' || channel === 'SMS') {
        if (destino.length < 12 || destino.length > 13) {
          isValid = false
          errorMsg = 'Número inválido. O formato deve conter DDI+DDD+Número.'
        }
      } else if (channel === 'Email') {
        if (!destino.includes('@')) {
          isValid = false
          errorMsg = 'E-mail inválido'
        }
      }

      if (channel === 'WhatsApp' && isValid) {
        payload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: destino,
          type: 'template',
          template: {
            name: template.nome_meta,
            language: { code: 'pt_BR' },
            components: [
              {
                type: 'body',
                parameters: variables.map((v: string) => ({
                  type: 'text',
                  parameter_name: v,
                  text: String(resolveVariable(mapping, v, debito)),
                })),
              },
            ],
          },
        }

        dispatchTasks.push(async () => {
          const sendResult = await sendWhatsAppMessage(
            WHATSAPP_API_TOKEN || '',
            WHATSAPP_PHONE_NUMBER_ID || '',
            payload,
          )
          disparosToInsert.push({
            acao_id: actualActionId,
            debito_id: debito.IdParcela,
            contribuinte_crc: debito.IdDevedor,
            telefone_destino: destino,
            status: sendResult.ok ? 'Enviado' : 'Erro',
            payload_enviado: payload,
            mensagem_erro: sendResult.ok
              ? null
              : sendResult.metaData
                ? JSON.stringify(sendResult.metaData)
                : sendResult.error,
            meta_message_id: sendResult.metaData?.messages?.[0]?.id || null,
          })
        })
      } else if (channel === 'SMS' && isValid) {
        payload = {
          to: destino,
          text: replaceVariables(template.texto, mapping, debito),
        }
        disparosToInsert.push({
          acao_id: actualActionId,
          debito_id: debito.IdParcela,
          contribuinte_crc: debito.IdDevedor,
          telefone_destino: destino,
          status: 'Enviado',
          payload_enviado: payload,
          mensagem_erro: null,
        })
      } else if (channel === 'Email' && isValid) {
        payload = {
          to: destino,
          subject: replaceVariables(template.assunto, mapping, debito),
          body: replaceVariables(template.corpo, mapping, debito),
        }
        disparosToInsert.push({
          acao_id: actualActionId,
          debito_id: debito.IdParcela,
          contribuinte_crc: debito.IdDevedor,
          telefone_destino: destino,
          status: 'Enviado',
          payload_enviado: payload,
          mensagem_erro: null,
        })
      } else {
        disparosToInsert.push({
          acao_id: actualActionId,
          debito_id: debito.IdParcela,
          contribuinte_crc: debito.IdDevedor,
          telefone_destino: destino,
          status: 'Invalido',
          payload_enviado: null,
          mensagem_erro: errorMsg,
        })
      }
    }

    if (isManual && contatosSelecionados && contatosSelecionados.length > 0) {
      for (const debito of debitos) {
        for (const contato of contatosSelecionados) {
          const formattedContato = channel === 'Email' ? contato.trim() : formatPhone(contato)
          if (!formattedContato) continue
          processDestino(debito, formattedContato)
        }
      }
    } else {
      for (const debito of debitos) {
        const { data: contatos } = await supabase
          .from('contatos')
          .select('*')
          .eq('contribuinte_crc', debito.IdDevedor)

        let destinos: string[] = []
        if (contatos && contatos.length > 0) {
          destinos = contatos
            .filter((c: any) => (channel === 'Email' ? c.tipo === 'email' : c.tipo !== 'email'))
            .map((c: any) => (channel === 'Email' ? c.valor.trim() : formatPhone(c.valor)))
            .filter(Boolean)
        } else {
          if (channel === 'Email' && debito.Contribuintes?.Email) {
            destinos = debito.Contribuintes.Email.split(/[,;/]/)
              .map((e: string) => e.trim())
              .filter(Boolean)
          } else if (channel !== 'Email' && debito.Contribuintes?.Telefones) {
            destinos = debito.Contribuintes.Telefones.split(/[,;/]/)
              .map((t: string) => formatPhone(t))
              .filter(Boolean)
          }
        }

        if (destinos.length === 0) {
          disparosToInsert.push({
            acao_id: actualActionId,
            debito_id: debito.IdParcela,
            contribuinte_crc: debito.IdDevedor,
            telefone_destino: null,
            status: channel === 'Email' ? 'Sem_Email' : 'Sem_Telefone',
            payload_enviado: null,
            mensagem_erro: 'Nenhum contato encontrado',
          })
          continue
        }

        const uniqueDestinos = Array.from(new Set(destinos))
        for (const destino of uniqueDestinos) {
          processDestino(debito, destino)
        }
      }
    }

    const CONCURRENCY = 20
    for (let i = 0; i < dispatchTasks.length; i += CONCURRENCY) {
      const chunkTasks = dispatchTasks.slice(i, i + CONCURRENCY)
      await Promise.all(chunkTasks.map((t) => t()))
    }

    if (disparosToInsert.length > 0) {
      const chunkSize = 500
      for (let i = 0; i < disparosToInsert.length; i += chunkSize) {
        const { error: insertError } = await supabase
          .from('disparos_meta')
          .insert(disparosToInsert.slice(i, i + chunkSize))
        if (insertError) {
          console.error('Error inserting disparos batch:', insertError)
        }
      }
    }

    await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)

    return new Response(JSON.stringify({ success: true, processed: disparosToInsert.length }), {
      status: 200,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    console.error('Typebot webhook error:', err)
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
