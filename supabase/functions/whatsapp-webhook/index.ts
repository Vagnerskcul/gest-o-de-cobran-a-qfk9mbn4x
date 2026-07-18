import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const STATUS_MAP: Record<string, string> = {
  sent: 'Enviado',
  delivered: 'Entregue',
  read: 'Lido',
  failed: 'Erro',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL')!
  const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
  const supabase = createClient(supabaseUrl, supabaseKey)

  if (req.method === 'GET') {
    const url = new URL(req.url)
    const mode = url.searchParams.get('hub.mode')
    const token = url.searchParams.get('hub.verify_token')
    const challenge = url.searchParams.get('hub.challenge')
    const verifyToken = Deno.env.get('WHATSAPP_WEBHOOK_VERIFY_TOKEN')

    if (mode === 'subscribe' && token && token === verifyToken) {
      return new Response(challenge, {
        status: 200,
        headers: { 'Content-Type': 'text/plain' },
      })
    }
    return new Response('Forbidden', { status: 403, headers: corsHeaders })
  }

  if (req.method === 'POST') {
    try {
      const body = await req.json()
      const entries: any[] = body?.entry || []

      for (const entry of entries) {
        const changes: any[] = entry?.changes || []
        for (const change of changes) {
          await processStatuses(supabase, change)
          await processIncomingMessages(supabase, change)
        }
      }

      return new Response(JSON.stringify({ success: true }), {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    } catch (err: any) {
      console.error('Webhook processing error:', err)
      return new Response(JSON.stringify({ error: err.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }
  }

  return new Response('Method not allowed', {
    status: 405,
    headers: corsHeaders,
  })
})

async function processStatuses(supabase: any, change: any) {
  const statuses: any[] = change?.value?.statuses || []
  for (const statusObj of statuses) {
    const wamid: string | undefined = statusObj.id
    const rawStatus: string | undefined = statusObj.status
    const errors: any[] | undefined = statusObj.errors

    if (!wamid || !rawStatus) continue

    const mappedStatus = STATUS_MAP[rawStatus] || rawStatus
    const updateData: Record<string, any> = { status: mappedStatus }

    if (rawStatus === 'failed' && errors && errors.length > 0) {
      updateData.mensagem_erro = errors
        .map((e) => `${e.title || 'Erro'}: ${e.message || ''}`.trim())
        .join('; ')
    } else if (mappedStatus !== 'Erro') {
      updateData.mensagem_erro = null
    }

    await supabase.from('disparos_meta').update(updateData).eq('meta_message_id', wamid)
  }
}

async function processIncomingMessages(supabase: any, change: any) {
  const messages: any[] = change?.value?.messages || []
  for (const message of messages) {
    const from: string | undefined = message.from
    const messageType: string = message.type
    const contextWamid: string | undefined = message.context?.id

    let buttonPayload: string | undefined
    let buttonText: string | undefined

    if (messageType === 'button' && message.button) {
      buttonPayload = message.button.payload || message.button.text
      buttonText = message.button.text
    } else if (messageType === 'interactive' && message.interactive) {
      const interactiveType = message.interactive.type
      if (interactiveType === 'button_reply' && message.interactive.button_reply) {
        buttonPayload = message.interactive.button_reply.id
        buttonText = message.interactive.button_reply.title
      } else if (interactiveType === 'list_reply' && message.interactive.list_reply) {
        buttonPayload = message.interactive.list_reply.id
        buttonText = message.interactive.list_reply.title
      }
    }

    if (!buttonPayload && !buttonText) continue

    const wamidToLookup = contextWamid || message.context?.message_id
    if (!wamidToLookup) continue

    const { data: disparos, error: lookupError } = await supabase
      .from('disparos_meta')
      .select('debito_id, contribuinte_crc, carteira_id')
      .eq('meta_message_id', wamidToLookup)
      .limit(1)

    if (lookupError || !disparos || disparos.length === 0 || !disparos[0].debito_id) continue
    const disparo = disparos[0]

    const clickedText = buttonText || buttonPayload
    const isPagar =
      clickedText?.toLowerCase().includes('pagar') || buttonPayload?.toLowerCase().includes('pagar')
    const isParcelar =
      clickedText?.toLowerCase().includes('parcelar') ||
      buttonPayload?.toLowerCase().includes('parcelar')

    if (!isPagar && !isParcelar) continue

    const descricao = isPagar
      ? 'Contribuinte clicou em: Pagar Agora!'
      : 'Contribuinte clicou em: Quero Parcelar!'

    await supabase.from('ocorrencias_debito').insert({
      debito_id: disparo.debito_id,
      carteira_id: disparo.carteira_id || null,
      etapa: 'Interação WhatsApp',
      descricao,
      user_id: null,
    })
  }
}
