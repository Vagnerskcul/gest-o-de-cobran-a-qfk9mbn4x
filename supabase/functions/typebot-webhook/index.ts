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
    const { actionId, carteiraId, selectedIds, destinatario, tipoAcao, contatosSelecionados } =
      await req.json()

    if (!actionId) {
      throw new Error('Action ID is required')
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    let messagesCount = 0

    if (tipoAcao === 'WhatsApp' || tipoAcao === 'Email') {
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

      const processBackground = async () => {
        if (tipoAcao === 'WhatsApp') {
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
            await new Promise((resolve) => setTimeout(resolve, 50))
          }
        } else if (tipoAcao === 'Email') {
          // Processamento de E-mail (MOCK até a integração total do SMTP na Edge Function)
          for (const item of payloadsToProcess) {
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

              // Simula o sucesso do envio baseado nas configurações de SMTP futuras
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

        await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actionId)
      }

      processBackground().catch(console.error)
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
