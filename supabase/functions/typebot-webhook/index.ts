import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.13'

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
      filtroContatos,
    } = await req.json()

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    const processBackground = async (payloads: any[], tipo: string, acaoId: string) => {
      const { data: acao } = (await supabase
        .from('acoes_carteira')
        .select('tipo_acao, template_id')
        .eq('id', acaoId)
        .single()) as any
      const tplId = acao?.template_id

      let templateWpp = null
      let templateEmail = null
      let templateSms = null

      if (tipo === 'WhatsApp' && tplId) {
        const { data } = await supabase
          .from('whatsapp_templates')
          .select('*')
          .eq('id', tplId)
          .single()
        templateWpp = data
      } else if (tipo === 'Email' && tplId) {
        const { data } = await supabase.from('email_templates').select('*').eq('id', tplId).single()
        templateEmail = data
      } else if (tipo === 'SMS' && tplId) {
        const { data } = await supabase.from('sms_templates').select('*').eq('id', tplId).single()
        templateSms = data
      }

      const replaceVars = (text: string, item: any) => {
        if (!text) return ''
        const formattedValue = new Intl.NumberFormat('pt-BR', {
          style: 'currency',
          currency: 'BRL',
        }).format(item.valor_a_pagar || 0)
        return text
          .replace(/\{\{nome\}\}/g, item.nome || '')
          .replace(/\{\{cadastro\}\}/g, item.cadastro || '')
          .replace(/\{\{endereco\}\}/g, item.endereco || '')
          .replace(/\{\{valor_a_pagar\}\}/g, formattedValue)
      }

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

        const templateName = templateWpp ? templateWpp.nome_meta : 'cobranca_iptu_2025'
        let variaveis = templateWpp?.variaveis || []
        if (!Array.isArray(variaveis) || variaveis.length === 0) {
          if (templateName === 'cobranca_iptu_2025') {
            variaveis = ['contribuinte', 'cadastro', 'endereco', 'valor_a_pagar']
          }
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

            const parameters = variaveis.map((v: string) => {
              let text = ''
              const varName = v.trim()
              if (varName === 'contribuinte' || varName === 'nome') text = item.nome
              else if (varName === 'cadastro') text = item.cadastro
              else if (varName === 'endereco') text = item.endereco
              else if (varName === 'valor_a_pagar')
                text = new Intl.NumberFormat('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                }).format(item.valor_a_pagar || 0)

              return {
                type: 'text',
                parameter_name: varName,
                text: String(text || 'N/I')
                  .substring(0, 1024)
                  .trim(),
              }
            })

            const payload = {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: phoneDigits,
              type: 'template',
              template: {
                name: templateName,
                language: { code: 'pt_BR' },
                components: [
                  {
                    type: 'body',
                    parameters: parameters,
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
        const { data: smtpConfig } = await supabase.from('configuracoes_smtp').select('*').single()

        let transporter: any = null
        if (smtpConfig && smtpConfig.host) {
          transporter = nodemailer.createTransport({
            host: smtpConfig.host,
            port: smtpConfig.port,
            secure: smtpConfig.secure,
            auth: {
              user: smtpConfig.user_email,
              pass: smtpConfig.password,
            },
          })
        }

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

            if (transporter && smtpConfig) {
              let htmlCorpo = ''
              let assunto = 'Aviso de Cobrança'

              if (templateEmail) {
                assunto = replaceVars(templateEmail.assunto, item)
                htmlCorpo = `
                  <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
                    ${templateEmail.cabecalho_url ? `<img src="${templateEmail.cabecalho_url}" style="max-width: 100%; display: block; margin-bottom: 20px;" />` : ''}
                    <div style="color: #333; margin-top: 20px; white-space: pre-wrap; font-size: 14px; line-height: 1.5;">${replaceVars(templateEmail.corpo, item)}</div>
                    ${templateEmail.rodape_assinatura ? `<div style="margin-top: 30px; font-size: 12px; color: #666; white-space: pre-wrap; border-top: 1px solid #eee; padding-top: 20px;">${replaceVars(templateEmail.rodape_assinatura, item)}</div>` : ''}
                  </div>
                `
              } else {
                const formattedValue = new Intl.NumberFormat('pt-BR', {
                  style: 'currency',
                  currency: 'BRL',
                }).format(item.valor_a_pagar || 0)
                htmlCorpo = `
                  <div style="font-family: sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #eee; border-radius: 8px;">
                    <h2 style="color: #333;">Aviso de Cobrança</h2>
                    <p>Olá <strong>${item.nome}</strong>,</p>
                    <p>Identificamos um débito em aberto referente ao seu imóvel.</p>
                    <div style="background-color: #f9f9f9; padding: 15px; border-radius: 5px; margin: 20px 0;">
                      <p style="margin: 5px 0;"><strong>Inscrição:</strong> ${item.cadastro}</p>
                      <p style="margin: 5px 0;"><strong>Endereço:</strong> ${item.endereco}</p>
                      <p style="margin: 5px 0;"><strong>Valor em Aberto:</strong> <span style="color: #e53e3e; font-weight: bold;">${formattedValue}</span></p>
                    </div>
                    <p>Por favor, regularize sua situação o mais breve possível para evitar maiores encargos.</p>
                    <p style="color: #666; font-size: 12px; margin-top: 30px;">Esta é uma mensagem automática, por favor não responda.</p>
                  </div>
                `
              }

              const mailOptions = {
                from: `"${smtpConfig.from_name}" <${smtpConfig.from_email}>`,
                to: item.email,
                subject: assunto,
                html: htmlCorpo,
              }

              await transporter.sendMail(mailOptions)

              await supabase
                .from('disparos_meta')
                .update({
                  status: 'Entregue',
                  mensagem_erro: null,
                  payload_enviado: mailOptions,
                })
                .eq('id', item.id)
            } else {
              await supabase
                .from('disparos_meta')
                .update({
                  status: 'Erro',
                  mensagem_erro: 'Configuração SMTP não encontrada',
                  payload_enviado: { to: item.email, subject: 'Aviso de Cobrança' },
                })
                .eq('id', item.id)
            }
          } catch (err: any) {
            await supabase
              .from('disparos_meta')
              .update({
                status: 'Erro',
                mensagem_erro: err.message,
                payload_enviado: { error: err.message, stack: err.stack },
              })
              .eq('id', item.id)
          }
          await new Promise((resolve) => setTimeout(resolve, 50))
        }
      } else if (tipo === 'SMS') {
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

            const formattedValue = new Intl.NumberFormat('pt-BR', {
              style: 'currency',
              currency: 'BRL',
            }).format(item.valor_a_pagar || 0)
            let smsMessage = `Aviso de Cobrança: Débito de ${formattedValue} para o imóvel Inscr. ${item.cadastro}. Regularize sua situação.`

            if (templateSms) {
              smsMessage = replaceVars(templateSms.texto, item)
            }

            const payload = {
              to: item.telefone,
              message: smsMessage,
            }

            await supabase
              .from('disparos_meta')
              .update({
                status: 'Entregue',
                mensagem_erro: 'SMS processado com sucesso (Integração Simulada)',
                payload_enviado: payload,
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
          telefone: tipo === 'WhatsApp' || tipo === 'SMS' ? d.telefone_destino : undefined,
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

    if (tipoAcao === 'WhatsApp' || tipoAcao === 'Email' || tipoAcao === 'SMS') {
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
        } else if (destinatario === 'apenas_compromissarios') {
          alvos = fisicoOutros.filter(
            (fo: any) =>
              fo.Identificacao && String(fo.Identificacao).toUpperCase().includes('COMPROMISSARIO'),
          )
        } else {
          alvos = fisicoOutros
        }

        const filterContactType = (tipo: string, filtro: string) => {
          if (!filtro || filtro === 'todos') return true
          if (filtro === 'contribuinte')
            return ['telefone_celular', 'telefone_fixo', 'email'].includes(tipo)
          if (filtro === 'conjuge')
            return ['telefone_celular', 'telefone_fixo', 'email', 'celular_conjuge'].includes(tipo)
          if (filtro === 'socios')
            return ['telefone_celular', 'telefone_fixo', 'email', 'celular_socio'].includes(tipo)
          if (filtro === 'parentes')
            return [
              'telefone_celular',
              'telefone_fixo',
              'email',
              'celular_mae',
              'celular_pai',
              'celular_filho',
              'celular_irmao',
            ].includes(tipo)
          return true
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

          if (contatosArray.length > 0) {
            telefonesParaEnviar = contatosArray
              .filter((c: any) => c.tipo !== 'email' && filterContactType(c.tipo, filtroContatos))
              .map((c: any) => c.valor)
            emailsParaEnviar = contatosArray
              .filter((c: any) => c.tipo === 'email' && filterContactType(c.tipo, filtroContatos))
              .map((c: any) => c.valor)
          }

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

          if (tipoAcao === 'WhatsApp' || tipoAcao === 'SMS') {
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
                telefone_destino: email,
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
