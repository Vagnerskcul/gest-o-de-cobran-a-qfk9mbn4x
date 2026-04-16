import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

// Meta API config based on User setup
const META_API_URL = 'https://graph.facebook.com/v23.0/952640177921655/messages'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const { actionId, carteiraId, selectedIds, destinatario, tipoAcao } = await req.json()

    if (!actionId) {
      throw new Error('Action ID is required')
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    // Using service role to update disparos reliably in background
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    let messagesCount = 0

    if (tipoAcao === 'WhatsApp') {
      // 1. Fetch Debitos data synchronously
      const { data: debitosData, error: debitosError } = await supabase
        .from('Debitos_imoveis')
        .select(`
          IdGuia,
          VlrTotalGuia,
          Fisicos (
            Inscricao,
            ImovelEndereco,
            Fisico_outros (
              Crc,
              EhPrincipal,
              Contribuintes (
                CRC,
                Nome,
                Telefones,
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

      // 2. Prepare payloads and initial tracking records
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
          alvos = fisicoOutros.filter((fo: any) => fo.EhPrincipal === 'SIM')
          if (alvos.length === 0 && fisicoOutros.length > 0) alvos = [fisicoOutros[0]]
        } else {
          alvos = fisicoOutros
        }

        for (const alvo of alvos) {
          const contribuinte = Array.isArray(alvo.Contribuintes)
            ? alvo.Contribuintes[0]
            : alvo.Contribuintes
          if (!contribuinte) continue

          const uuid = crypto.randomUUID()
          const nome = contribuinte.Nome || 'Contribuinte'

          let telefone = contribuinte.Telefones
          const contatosArray = Array.isArray(contribuinte.contatos)
            ? contribuinte.contatos
            : contribuinte.contatos
              ? [contribuinte.contatos]
              : []
          const celulares = contatosArray.filter((c: any) => c.tipo === 'telefone_celular')
          if (celulares.length > 0) {
            telefone = celulares[0].valor
          }

          disparosInitial.push({
            id: uuid,
            acao_id: actionId,
            debito_id: debito.IdGuia,
            contribuinte_crc: contribuinte.CRC,
            telefone_destino: telefone || null,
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
      }

      messagesCount = disparosInitial.length

      // 3. Insert 'Processando' records immediately so the dashboard reflects the status right away
      if (disparosInitial.length > 0) {
        const CHUNK_SIZE = 1000
        for (let i = 0; i < disparosInitial.length; i += CHUNK_SIZE) {
          const chunk = disparosInitial.slice(i, i + CHUNK_SIZE)
          const { error: insertError } = await supabase.from('disparos_meta').insert(chunk)
          if (insertError) console.error('Error inserting initial logs:', insertError)
        }
      }

      await supabase.from('acoes_carteira').update({ status: 'Em Andamento' }).eq('id', actionId)

      // 4. Create the background worker logic
      const processBackground = async () => {
        let metaToken = Deno.env.get('META_API_TOKEN')
        if (
          !metaToken ||
          metaToken === 'EAA_INSIRA_SEU_TOKEN_AQUI' ||
          metaToken === 'mock_or_missing_token'
        ) {
          metaToken =
            'EAAcAfo3lycIBQ1FEh8nSqzYxNh2Tlfgl4G3ZB1rlyRpa8CWJoF7EZBV8aV2Amsfo2y7sfWM2qbZA2AZB81neWxWuIOGWiIijhoWl8iJBccBq7YExhTQAVlA1DTNu0MoJZBS583nFwbC0khTDyWg5w3alzQvILNdv8AoTJaCaN1H1bTiFuIbugE8kwc9WoygZDZD'
        }

        for (const item of payloadsToProcess) {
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

          // Delay to respect rate limits of Meta API (20 req/s roughly safe)
          await new Promise((resolve) => setTimeout(resolve, 50))
        }

        await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actionId)
      }

      // 5. Execute processing asynchronously so the response can be returned instantly
      processBackground().catch(console.error)
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Processamento em lote iniciado! ${messagesCount} mensagens foram programadas e estão sendo enviadas em segundo plano.`,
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
