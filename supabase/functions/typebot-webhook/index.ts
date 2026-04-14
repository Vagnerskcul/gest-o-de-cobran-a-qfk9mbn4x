import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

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

          if (telefone) {
            let phoneDigits = telefone.replace(/\D/g, '')

            // Adiciona o DDI do Brasil (55) caso o número tenha apenas o formato local (DDD + Número)
            if (phoneDigits.length === 10 || phoneDigits.length === 11) {
              phoneDigits = '55' + phoneDigits
            }

            if (phoneDigits.length >= 12) {
              const formattedValue = new Intl.NumberFormat('pt-BR', {
                style: 'currency',
                currency: 'BRL',
              }).format(valor_a_pagar)

              payloads.push({
                messaging_product: 'whatsapp',
                recipient_type: 'individual',
                to: phoneDigits,
                type: 'template',
                template: {
                  name: 'cobranca_iptu_2025',
                  language: {
                    code: 'pt_BR',
                  },
                  components: [
                    {
                      type: 'body',
                      parameters: [
                        { type: 'text', text: nome },
                        { type: 'text', text: cadastro },
                        { type: 'text', text: endereco },
                        { type: 'text', text: formattedValue },
                      ],
                    },
                  ],
                },
                // Dados adicionais para facilitar o mapeamento em ferramentas como Typebot / N8N
                contribuinte: nome,
                cadastro: cadastro,
                endereco: endereco,
                valor_a_pagar: formattedValue,
                telefone: phoneDigits,
              })
            }
          }
        }
      }

      console.log('Payloads para envio (Meta API / Typebot):', JSON.stringify(payloads, null, 2))
      messagesCount = payloads.length

      for (const payload of payloads) {
        try {
          const response = await fetch('https://viewer.cwmkt.com.br/ourinhos-zvnn0n0', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Accept: 'application/json',
            },
            body: JSON.stringify(payload),
          })

          const responseText = await response.text()
          console.log(`Resposta do envio para ${payload.to}:`, response.status, responseText)

          if (!response.ok) {
            console.error(`Falha ao enviar mensagem para ${payload.to}. Status: ${response.status}`)
          }
        } catch (err) {
          console.error(`Erro na requisição para ${payload.to}:`, err)
        }
      }
    }

    // Atualiza a ação para concluída após o disparo
    await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actionId)

    return new Response(
      JSON.stringify({
        success: true,
        message: `Disparo via ${tipoAcao} processado com sucesso! ${messagesCount} mensagem(ns) preparada(s).`,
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
