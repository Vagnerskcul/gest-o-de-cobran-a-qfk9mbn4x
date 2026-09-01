import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import nodemailer from 'npm:nodemailer@6.9.13'
import { corsHeaders } from '../_shared/cors.ts'

function formatPhone(phone: string): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 10 || digits.length === 11) {
    digits = '55' + digits
  }
  return digits
}

function isValidPhone(phone: string): boolean {
  if (!phone) return false
  const formatted = formatPhone(phone)
  return formatted.length >= 12 && formatted.length <= 13
}

function isValidEmail(email: string): boolean {
  if (!email) return false
  const trimmed = email.trim()
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)
}

function sanitizeMetaParam(text: string): string {
  if (!text) return 'Contribuinte'
  return String(text)
    .replace(/[\r\n\t]+/g, ' ')
    .trim()
}

async function sendWhatsAppMessage(token: string, phoneId: string, payload: any) {
  if (!token || !phoneId)
    return { ok: false, error: 'Tokens do WhatsApp não configurados nas variáveis de ambiente' }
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
      return { ok: false, error: data.error?.message || `Erro Meta: ${res.status}`, metaData: data }
    }
    return { ok: true, metaData: data }
  } catch (err: any) {
    return { ok: false, error: err.message }
  }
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
    const { campanhaId, isTest, testDestination, testName, canal, templateId } = body

    // 1. MODO TESTE RÁPIDO
    if (isTest) {
      const targetChannel = canal || 'WhatsApp'
      const targetDest = testDestination || ''
      const contribuinteNome = testName || 'Contribuinte Teste'

      if (targetChannel === 'WhatsApp') {
        const { data: template } = await supabase
          .from('whatsapp_templates')
          .select('*')
          .eq('id', templateId)
          .single()

        if (!template) throw new Error('Template WhatsApp não encontrado')

        const formattedPhone = formatPhone(targetDest)
        if (!isValidPhone(formattedPhone)) {
          return new Response(
            JSON.stringify({
              success: false,
              error: 'Telefone inválido. Formato esperado: (DDD) 99999-9999',
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        }

        const components: any[] = []

        const headerType = String(template.header_type || '').toUpperCase()
        const headerMediaUrl = body.headerMediaUrl || template.header_media_url

        if (headerType === 'IMAGE' && headerMediaUrl) {
          components.push({
            type: 'header',
            parameters: [
              {
                type: 'image',
                image: { link: headerMediaUrl.trim() },
              },
            ],
          })
        }

        components.push({
          type: 'body',
          parameters: [
            {
              type: 'text',
              parameter_name: 'contribuinte',
              text: sanitizeMetaParam(contribuinteNome),
            },
          ],
        })

        const payload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: formattedPhone,
          type: 'template',
          template: {
            name: template.nome_meta || 'refis_2026_geral',
            language: { code: 'pt_BR' },
            components,
          },
        }

        const token = Deno.env.get('WHATSAPP_API_TOKEN')
        const phoneId = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

        if (!token || !phoneId) {
          return new Response(
            JSON.stringify({
              success: true,
              simulated: true,
              message: 'Simulação de envio (WHATSAPP_API_TOKEN ou PHONE_ID não configurados)',
              payload,
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        }

        const sendRes = await sendWhatsAppMessage(token, phoneId, payload)
        return new Response(
          JSON.stringify({
            success: sendRes.ok,
            error: sendRes.error,
            metaData: sendRes.metaData,
            payload,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      } else if (targetChannel === 'Email') {
        const { data: template } = await supabase
          .from('email_templates')
          .select('*')
          .eq('id', templateId)
          .single()

        if (!template) throw new Error('Template de Email não encontrado')
        if (!isValidEmail(targetDest)) {
          return new Response(JSON.stringify({ success: false, error: 'E-mail inválido' }), {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          })
        }

        const { data: smtpConfig } = await supabase
          .from('configuracoes_smtp')
          .select('*')
          .maybeSingle()

        if (!smtpConfig || !smtpConfig.host || !smtpConfig.user_email) {
          return new Response(
            JSON.stringify({
              success: false,
              error: 'Servidor SMTP não configurado em Configurações > Servidores (SMTP/SMS)',
            }),
            { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
          )
        }

        const transporter = nodemailer.createTransporter({
          host: smtpConfig.host,
          port: smtpConfig.port || 587,
          secure: smtpConfig.secure === true || smtpConfig.port === 465,
          auth: {
            user: smtpConfig.user_email,
            pass: smtpConfig.password,
          },
          tls: {
            rejectUnauthorized: false,
          },
        })

        const subject = (template.assunto || 'REFIS 2026 OURINHOS').replace(
          /\{\{contribuinte\}\}/gi,
          contribuinteNome,
        )
        const bodyText = (template.corpo || '').replace(/\{\{contribuinte\}\}/gi, contribuinteNome)

        const fromAddress = smtpConfig.from_name
          ? `"${smtpConfig.from_name}" <${smtpConfig.from_email || smtpConfig.user_email}>`
          : smtpConfig.from_email || smtpConfig.user_email

        const mailInfo = await transporter.sendMail({
          from: fromAddress,
          to: targetDest.trim(),
          subject: subject,
          text: bodyText,
        })

        return new Response(
          JSON.stringify({
            success: true,
            message: 'E-mail de teste enviado com sucesso via SMTP!',
            messageId: mailInfo.messageId,
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }
    }

    // 2. PROCESSAMENTO DE CAMPANHA EM LOTE
    if (!campanhaId) {
      throw new Error('campanhaId é obrigatório')
    }

    const { data: campanha, error: campErr } = await supabase
      .from('campanhas')
      .select('*')
      .eq('id', campanhaId)
      .single()

    if (campErr || !campanha) {
      throw new Error('Campanha não encontrada')
    }

    const channel = campanha.canal
    const templateIdToUse = campanha.template_id

    let templateWhatsApp: any = null
    let templateEmail: any = null

    if (channel === 'WhatsApp') {
      const { data } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('id', templateIdToUse)
        .single()
      templateWhatsApp = data
    } else if (channel === 'Email') {
      const { data } = await supabase
        .from('email_templates')
        .select('*')
        .eq('id', templateIdToUse)
        .single()
      templateEmail = data
    }

    let smtpTransporter: any = null
    let smtpConfig: any = null

    if (channel === 'Email') {
      const { data } = await supabase.from('configuracoes_smtp').select('*').maybeSingle()

      smtpConfig = data
      if (!smtpConfig || !smtpConfig.host || !smtpConfig.user_email) {
        throw new Error(
          'Servidor SMTP não configurado no sistema em Configurações > Servidores (SMTP/SMS)',
        )
      }

      smtpTransporter = nodemailer.createTransporter({
        host: smtpConfig.host,
        port: smtpConfig.port || 587,
        secure: smtpConfig.secure === true || smtpConfig.port === 465,
        auth: {
          user: smtpConfig.user_email,
          pass: smtpConfig.password,
        },
        tls: {
          rejectUnauthorized: false,
        },
      })
    }

    const WHATSAPP_API_TOKEN = Deno.env.get('WHATSAPP_API_TOKEN')
    const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

    // Buscar todos os disparos com status 'Processando' para esta campanha
    const { data: disparos, error: dispErr } = await supabase
      .from('disparos_campanha')
      .select('*')
      .eq('campanha_id', campanhaId)
      .eq('status', 'Processando')

    if (dispErr) {
      throw new Error(`Erro ao buscar disparos: ${dispErr.message}`)
    }

    let totalEnviados = 0
    let totalFalhas = 0
    let totalSemContato = 0

    const CONCURRENCY = channel === 'Email' ? 5 : 15

    for (let i = 0; i < (disparos || []).length; i += CONCURRENCY) {
      const chunk = disparos!.slice(i, i + CONCURRENCY)

      await Promise.all(
        chunk.map(async (item: any) => {
          const nome = item.contribuinte_nome || 'Contribuinte'
          const destino = item.destino

          // Sem contato válido
          if (!destino || destino.trim() === '') {
            totalSemContato++
            await supabase
              .from('disparos_campanha')
              .update({
                status: 'Sem_Contato',
                mensagem_erro: 'Nenhum contato válido cadastrado',
              })
              .eq('id', item.id)
            return
          }

          if (channel === 'WhatsApp') {
            const formatted = formatPhone(destino)
            if (!isValidPhone(formatted)) {
              totalFalhas++
              await supabase
                .from('disparos_campanha')
                .update({
                  status: 'Invalido',
                  mensagem_erro: 'Telefone inválido (deve conter DDD e 8 ou 9 dígitos)',
                })
                .eq('id', item.id)
              return
            }

            const components: any[] = []
            const headerType = String(templateWhatsApp?.header_type || '').toUpperCase()
            const headerMediaUrl =
              campanha.filtros_aplicados?.header_media_url || templateWhatsApp?.header_media_url

            if (headerType === 'IMAGE' && headerMediaUrl) {
              components.push({
                type: 'header',
                parameters: [
                  {
                    type: 'image',
                    image: { link: String(headerMediaUrl).trim() },
                  },
                ],
              })
            }

            components.push({
              type: 'body',
              parameters: [
                {
                  type: 'text',
                  parameter_name: 'contribuinte',
                  text: sanitizeMetaParam(nome),
                },
              ],
            })

            const payload = {
              messaging_product: 'whatsapp',
              recipient_type: 'individual',
              to: formatted,
              type: 'template',
              template: {
                name: templateWhatsApp?.nome_meta || 'refis_2026_geral',
                language: { code: 'pt_BR' },
                components,
              },
            }

            if (!WHATSAPP_API_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
              // Simulação
              totalEnviados++
              await supabase
                .from('disparos_campanha')
                .update({
                  status: 'Enviado',
                  payload_enviado: payload,
                  mensagem_erro: 'Simulado (Credenciais da Meta não configuradas no servidor)',
                })
                .eq('id', item.id)
            } else {
              const res = await sendWhatsAppMessage(
                WHATSAPP_API_TOKEN,
                WHATSAPP_PHONE_NUMBER_ID,
                payload,
              )
              if (res.ok) {
                totalEnviados++
                const metaId = res.metaData?.messages?.[0]?.id || null
                await supabase
                  .from('disparos_campanha')
                  .update({
                    status: 'Enviado',
                    payload_enviado: payload,
                    meta_message_id: metaId,
                    mensagem_erro: null,
                  })
                  .eq('id', item.id)
              } else {
                totalFalhas++
                await supabase
                  .from('disparos_campanha')
                  .update({
                    status: 'Falha',
                    payload_enviado: payload,
                    mensagem_erro: res.error || 'Erro ao enviar via API da Meta',
                  })
                  .eq('id', item.id)
              }
            }
          } else if (channel === 'Email') {
            const emailDest = destino.trim()
            if (!isValidEmail(emailDest)) {
              totalFalhas++
              await supabase
                .from('disparos_campanha')
                .update({
                  status: 'Invalido',
                  mensagem_erro: 'Formato de e-mail inválido',
                })
                .eq('id', item.id)
              return
            }

            const subject = (templateEmail?.assunto || 'REFIS 2026 OURINHOS').replace(
              /\{\{contribuinte\}\}/gi,
              nome,
            )
            const bodyText = (templateEmail?.corpo || '').replace(/\{\{contribuinte\}\}/gi, nome)

            const fromAddress = smtpConfig.from_name
              ? `"${smtpConfig.from_name}" <${smtpConfig.from_email || smtpConfig.user_email}>`
              : smtpConfig.from_email || smtpConfig.user_email

            try {
              const mailRes = await smtpTransporter.sendMail({
                from: fromAddress,
                to: emailDest,
                subject: subject,
                text: bodyText,
              })

              totalEnviados++
              await supabase
                .from('disparos_campanha')
                .update({
                  status: 'Enviado',
                  payload_enviado: { to: emailDest, subject },
                  meta_message_id: mailRes?.messageId || null,
                  mensagem_erro: null,
                })
                .eq('id', item.id)
            } catch (mailErr: any) {
              totalFalhas++
              await supabase
                .from('disparos_campanha')
                .update({
                  status: 'Falha',
                  payload_enviado: { to: emailDest, subject },
                  mensagem_erro: mailErr?.message || 'Falha no envio SMTP',
                })
                .eq('id', item.id)
            }
          }
        }),
      )
    }

    const totalProcessados = totalEnviados + totalFalhas + totalSemContato

    await supabase
      .from('campanhas')
      .update({
        status: totalFalhas > 0 && totalEnviados === 0 ? 'Erro' : 'Concluída',
        total_processados: totalProcessados,
        total_enviados: totalEnviados,
        total_falhas: totalFalhas,
        total_sem_contato: totalSemContato,
        completed_at: new Date().toISOString(),
      })
      .eq('id', campanhaId)

    return new Response(
      JSON.stringify({
        success: true,
        campanhaId,
        totalProcessados,
        totalEnviados,
        totalFalhas,
        totalSemContato,
      }),
      { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
    )
  } catch (err: any) {
    console.error('Process campanha error:', err)
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
