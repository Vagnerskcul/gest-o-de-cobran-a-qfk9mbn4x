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
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    let messagesCount = 0

    if (tipoAcao === 'WhatsApp') {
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
                Telefones
              )
            )
          )
        `)
        .in('IdGuia', selectedIds)

      if (debitosError) throw debitosError

      const payloads = []
      const disparosLogs = []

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

          const nome = contribuinte.Nome || 'Contribuinte'
          const telefone = contribuinte.Telefones

          if (!telefone || String(telefone).trim() === '') {
            disparosLogs.push({
              acao_id: actionId,
              debito_id: debito.IdGuia,
              contribuinte_crc: contribuinte.CRC,
              telefone_destino: null,
              status: 'Sem_Telefone',
              mensagem_erro: 'Contribuinte sem telefone cadastrado',
              payload_enviado: null,
            })
            continue
          }

          let phoneDigits = String(telefone).replace(/\D/g, '')

          if (phoneDigits.length >= 10 && phoneDigits.length <= 11) {
            phoneDigits = '55' + phoneDigits
          }

          if (phoneDigits.length < 12 || phoneDigits.length > 13 || !phoneDigits.startsWith('55')) {
            disparosLogs.push({
              acao_id: actionId,
              debito_id: debito.IdGuia,
              contribuinte_crc: contribuinte.CRC,
              telefone_destino: telefone,
              status: 'Invalido',
              mensagem_erro: 'Formato de telefone inválido para WhatsApp API',
              payload_enviado: null,
            })
            continue
          }

          const formattedValue = new Intl.NumberFormat('pt-BR', {
            style: 'currency',
            currency: 'BRL',
          }).format(valor_a_pagar)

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
                    { type: 'text', parameter_name: 'contribuinte', text: nome },
                    { type: 'text', parameter_name: 'cadastro', text: cadastro },
                    { type: 'text', parameter_name: 'endereco', text: endereco },
                    { type: 'text', parameter_name: 'valor_a_pagar', text: formattedValue },
                  ],
                },
              ],
            },
          }

          payloads.push({
            debito_id: debito.IdGuia,
            contribuinte_crc: contribuinte.CRC,
            telefone_destino: phoneDigits,
            payload: payload,
          })
        }
      }

      messagesCount = payloads.length
      let metaToken = Deno.env.get('META_API_TOKEN')

      if (
        !metaToken ||
        metaToken === 'EAA_INSIRA_SEU_TOKEN_AQUI' ||
        metaToken === 'mock_or_missing_token'
      ) {
        metaToken =
          'EAAcAfo3lycIBQ1FEh8nSqzYxNh2Tlfgl4G3ZB1rlyRpa8CWJoF7EZBV8aV2Amsfo2y7sfWM2qbZA2AZB81neWxWuIOGWiIijhoWl8iJBccBq7YExhTQAVlA1DTNu0MoJZBS583nFwbC0khTDyWg5w3alzQvILNdv8AoTJaCaN1H1bTiFuIbugE8kwc9WoygZDZD'
      }

      for (const p of payloads) {
        try {
          const response = await fetch(META_API_URL, {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${metaToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(p.payload),
          })

          const responseData = await response.json()

          if (!response.ok) {
            disparosLogs.push({
              acao_id: actionId,
              debito_id: p.debito_id,
              contribuinte_crc: p.contribuinte_crc,
              telefone_destino: p.telefone_destino,
              status: 'Erro',
              mensagem_erro: responseData.error?.message || 'Erro na API da Meta',
              payload_enviado: p.payload,
            })
          } else {
            disparosLogs.push({
              acao_id: actionId,
              debito_id: p.debito_id,
              contribuinte_crc: p.contribuinte_crc,
              telefone_destino: p.telefone_destino,
              status: 'Entregue',
              mensagem_erro: null,
              payload_enviado: p.payload,
            })
          }
        } catch (err: any) {
          disparosLogs.push({
            acao_id: actionId,
            debito_id: p.debito_id,
            contribuinte_crc: p.contribuinte_crc,
            telefone_destino: p.telefone_destino,
            status: 'Erro',
            mensagem_erro: err.message,
            payload_enviado: p.payload,
          })
        }
      }

      if (disparosLogs.length > 0) {
        await supabase.from('disparos_meta').insert(disparosLogs)
      }
    }

    await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actionId)

    return new Response(
      JSON.stringify({
        success: true,
        message: `Disparo processado via API Meta! ${messagesCount} mensagens enviadas.`,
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
