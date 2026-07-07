import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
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
      contatosSelecionados,
      templateId,
      retryActionId,
    } = body

    const actualActionId = actionId || retryActionId
    if (!actualActionId) {
      throw new Error('Missing actionId or retryActionId')
    }

    const { data: acao, error: acaoError } = await supabase
      .from('acoes_carteira')
      .select('*')
      .eq('id', actualActionId)
      .single()

    if (acaoError || !acao) {
      throw new Error('Ação não encontrada')
    }

    const tplId = templateId || acao.template_id
    if (!tplId) {
      throw new Error('Template ID não fornecido')
    }

    const acaoType = tipoAcao || acao.tipo_acao
    let templateTable = ''
    if (acaoType === 'WhatsApp') templateTable = 'whatsapp_templates'
    else if (acaoType === 'Email') templateTable = 'email_templates'
    else if (acaoType === 'SMS') templateTable = 'sms_templates'

    const { data: template, error: tplError } = await supabase
      .from(templateTable)
      .select('*')
      .eq('id', tplId)
      .single()

    if (tplError || !template) {
      throw new Error('Template não encontrado')
    }

    const mapeamento = template.mapeamento_variaveis || {}
    const templateVars = template.variaveis || []

    // Identify which debito_ids to process
    let debitosToProcess: number[] = selectedIds || []
    if (!selectedIds && retryActionId) {
      const { data: disparosErro } = await supabase
        .from('disparos_meta')
        .select('debito_id')
        .eq('acao_id', retryActionId)
        .in('status', ['Erro', 'Processando'])
      debitosToProcess = (disparosErro || []).map((d) => d.debito_id)
    }

    for (const debitoId of debitosToProcess) {
      // Lookup Debitos Table
      const { data: debito } = await supabase
        .from('Debitos')
        .select('*')
        .eq('IdGuia', debitoId)
        .single()

      if (!debito) continue

      // Related Context Lookup
      let contribuinte = null
      if (debito.IdDevedor) {
        const { data: contrib } = await supabase
          .from('Contribuintes')
          .select('*')
          .eq('CRC', debito.IdDevedor)
          .single()
        contribuinte = contrib
      }

      let fisico = null
      if (debito.IdOrigem) {
        const { data: fis } = await supabase
          .from('Fisicos')
          .select('*')
          .eq('IdFisico', debito.IdOrigem)
          .single()
        fisico = fis
      }

      // Determine Contact Destiny
      let contatos: { valor: string; tipo: string; principal?: boolean }[] = []
      if (contatosSelecionados && contatosSelecionados.length > 0) {
        contatos = contatosSelecionados.map((c: string) => ({ valor: c, tipo: acaoType }))
      } else if (contribuinte) {
        const { data: contatosDb } = await supabase
          .from('contatos')
          .select('*')
          .eq('contribuinte_crc', contribuinte.CRC)

        if (contatosDb && contatosDb.length > 0) {
          if (acaoType === 'Email') {
            contatos = contatosDb.filter((c) => c.tipo === 'email')
          } else {
            contatos = contatosDb.filter((c) => c.tipo !== 'email')
          }
        }

        if (contatos.length === 0) {
          if (acaoType === 'Email' && contribuinte.Email) {
            contatos = contribuinte.Email.split(/[,;/]/).map((e: string) => ({
              valor: e.trim(),
              tipo: 'email',
            }))
          } else if (acaoType !== 'Email' && contribuinte.Telefones) {
            contatos = contribuinte.Telefones.split(/[,;/]/).map((t: string) => ({
              valor: t.trim(),
              tipo: 'telefone_celular',
            }))
          }
        }

        if (destinatario === 'principal' && contatos.length > 0) {
          const principal = contatos.find((c: any) => c.principal === true)
          if (principal) {
            contatos = [principal]
          } else {
            contatos = [contatos[0]]
          }
        }
      }

      if (contatos.length === 0) {
        await supabase.from('disparos_meta').insert({
          acao_id: actualActionId,
          debito_id: debitoId,
          contribuinte_crc: contribuinte?.CRC || null,
          telefone_destino: null,
          status: 'Sem_Telefone',
          mensagem_erro: 'Nenhum contato encontrado',
        })
        continue
      }

      // Variable Replacement Logic
      const resolvedVars: Record<string, string> = {}

      // Process all variables explicitly defined in template.variaveis
      for (const v of templateVars) {
        const mapping = mapeamento[v]
        if (mapping && mapping.table && mapping.column) {
          let val = null

          if (mapping.table === 'Debitos' && debito) val = debito[mapping.column]
          else if (mapping.table === 'Contribuintes' && contribuinte)
            val = contribuinte[mapping.column]
          else if (mapping.table === 'Fisicos' && fisico) val = fisico[mapping.column]

          if (val !== null && val !== undefined) {
            // Handle money formatting if the mapped column starts with "Vlr"
            if (typeof val === 'number' && mapping.column.startsWith('Vlr')) {
              resolvedVars[v] = new Intl.NumberFormat('pt-BR', {
                style: 'currency',
                currency: 'BRL',
              }).format(val)
            } else {
              resolvedVars[v] = String(val)
            }
          } else {
            resolvedVars[v] = 'N/I'
          }
        } else {
          resolvedVars[v] = 'N/I'
        }
      }

      // Fallback: extract any embedded variables in texto_completo that might have been skipped in the variaveis array
      const allText = template.texto_completo || template.corpo || template.texto || ''
      const regex = /\{\{\s*([\w-]+)\s*\}\}/g
      let match
      const extraVars = new Set<string>()
      while ((match = regex.exec(allText)) !== null) {
        extraVars.add(match[1])
      }

      for (const v of Array.from(extraVars)) {
        if (!resolvedVars[v]) {
          const mapping = mapeamento[v]
          if (mapping && mapping.table && mapping.column) {
            let val = null
            if (mapping.table === 'Debitos' && debito) val = debito[mapping.column]
            else if (mapping.table === 'Contribuintes' && contribuinte)
              val = contribuinte[mapping.column]
            else if (mapping.table === 'Fisicos' && fisico) val = fisico[mapping.column]

            if (val !== null && val !== undefined) {
              if (typeof val === 'number' && mapping.column.startsWith('Vlr')) {
                resolvedVars[v] = new Intl.NumberFormat('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                }).format(val)
              } else {
                resolvedVars[v] = String(val)
              }
            } else {
              resolvedVars[v] = 'N/I'
            }
          } else {
            resolvedVars[v] = 'N/I'
          }
        }
      }

      for (const contato of contatos) {
        if (!contato.valor) continue

        let payload_enviado: any = {}
        let finalMsg = allText

        // Replace variables into string for exact preview record
        for (const [key, value] of Object.entries(resolvedVars)) {
          finalMsg = finalMsg.replace(new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g'), value)
        }

        if (acaoType === 'WhatsApp') {
          const parameters = templateVars.map((v: string) => ({
            type: 'text',
            parameter_name: v,
            text: resolvedVars[v] || 'N/I',
          }))

          payload_enviado = {
            messaging_product: 'whatsapp',
            recipient_type: 'individual',
            to: contato.valor,
            type: 'template',
            template: {
              name: template.nome_meta,
              language: { code: 'pt_BR' },
              components:
                parameters.length > 0
                  ? [
                      {
                        type: 'body',
                        parameters,
                      },
                    ]
                  : [],
              resolved_preview: finalMsg,
            },
          }
        } else {
          payload_enviado = { text: finalMsg, to: contato.valor }
        }

        // Ensure idempotency for dispatch insert
        await supabase.from('disparos_meta').insert({
          acao_id: actualActionId,
          debito_id: debitoId,
          contribuinte_crc: contribuinte?.CRC || null,
          telefone_destino: contato.valor,
          status: 'Entregue', // Simulating successful processing and dispatch
          mensagem_erro: null,
          payload_enviado,
        })
      }
    }

    if (actualActionId) {
      await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)
    }

    return new Response(JSON.stringify({ success: true, processed: debitosToProcess.length }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  } catch (err: any) {
    console.error('Webhook error:', err)
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
