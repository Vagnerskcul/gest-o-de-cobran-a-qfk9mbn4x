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
  if (table === 'Debitos') return debito[column] || ''
  if (table === 'Contribuintes' && debito.Contribuintes) return debito.Contribuintes[column] || ''
  if (table === 'Fisicos' && debito.Fisicos) return debito.Fisicos[column] || ''
  if (table === 'Tributos' && debito.Tributos) return debito.Tributos[column] || ''
  return ''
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
    } = body

    const actualActionId = actionId || retryActionId
    if (!actualActionId) throw new Error('Action ID is required')

    const { data: acao } = await supabase
      .from('acoes_carteira')
      .select('*')
      .eq('id', actualActionId)
      .single()
    if (!acao) throw new Error('Ação não encontrada')

    const tempId = templateId || acao.template_id
    if (!tempId) throw new Error('Template não definido')

    const channel = tipoAcao || acao.tipo_acao

    let template: any
    if (channel === 'WhatsApp') {
      const { data } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      template = data
    } else if (channel === 'Email') {
      const { data } = await supabase.from('email_templates').select('*').eq('id', tempId).single()
      template = data
    } else if (channel === 'SMS') {
      const { data } = await supabase.from('sms_templates').select('*').eq('id', tempId).single()
      template = data
    }

    if (!template) throw new Error('Template não encontrado')

    const mapping = template.mapeamento_variaveis || {}
    const variables = template.variaveis || []

    let parcelasToProcess = selectedIds || []
    if (retryActionId && parcelasToProcess.length === 0) {
      const { data: acaoDebitos } = await supabase
        .from('acao_debitos')
        .select('debito_id')
        .eq('acao_id', retryActionId)
      if (acaoDebitos) {
        parcelasToProcess = acaoDebitos.map((ad: any) => ad.debito_id)
      }
    }

    const { data: debitos } = await supabase
      .from('Debitos')
      .select(`
        *,
        Contribuintes ( * ),
        Fisicos ( * ),
        Tributos ( * )
      `)
      .in('IdParcela', parcelasToProcess)

    if (!debitos) throw new Error('Erro ao buscar débitos')

    const disparosToInsert = []

    if (isManual && contatosSelecionados && contatosSelecionados.length > 0) {
      for (const debito of debitos) {
        for (const contato of contatosSelecionados) {
          const formattedContato = channel === 'Email' ? contato.trim() : formatPhone(contato)
          if (!formattedContato) continue

          let payload = {}
          if (channel === 'WhatsApp') {
            payload = {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: formattedContato,
              type: 'template',
              template: {
                name: template.nome_meta,
                language: { code: 'pt_BR' },
                components: [
                  {
                    type: 'body',
                    parameters: variables.map((v: string) => ({
                      type: 'text',
                      text: String(resolveVariable(mapping, v, debito)),
                    })),
                  },
                ],
              },
            }
          } else if (channel === 'SMS') {
            payload = {
              to: formattedContato,
              text: replaceVariables(template.texto, mapping, debito),
            }
          } else if (channel === 'Email') {
            payload = {
              to: formattedContato,
              subject: replaceVariables(template.assunto, mapping, debito),
              body: replaceVariables(template.corpo, mapping, debito),
            }
          }

          disparosToInsert.push({
            acao_id: actualActionId,
            debito_id: debito.IdParcela,
            contribuinte_crc: debito.IdDevedor,
            telefone_destino: formattedContato,
            status: 'Enviado',
            payload_enviado: payload,
          })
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
          let payload = {}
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
                      text: String(resolveVariable(mapping, v, debito)),
                    })),
                  },
                ],
              },
            }
          } else if (channel === 'SMS' && isValid) {
            payload = {
              to: destino,
              text: replaceVariables(template.texto, mapping, debito),
            }
          } else if (channel === 'Email' && isValid) {
            payload = {
              to: destino,
              subject: replaceVariables(template.assunto, mapping, debito),
              body: replaceVariables(template.corpo, mapping, debito),
            }
          }

          disparosToInsert.push({
            acao_id: actualActionId,
            debito_id: debito.IdParcela,
            contribuinte_crc: debito.IdDevedor,
            telefone_destino: destino,
            status: isValid ? 'Enviado' : 'Invalido',
            payload_enviado: isValid ? payload : null,
            mensagem_erro: isValid ? null : errorMsg,
          })
        }
      }
    }

    if (disparosToInsert.length > 0) {
      const chunkSize = 500
      for (let i = 0; i < disparosToInsert.length; i += chunkSize) {
        await supabase.from('disparos_meta').insert(disparosToInsert.slice(i, i + chunkSize))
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
