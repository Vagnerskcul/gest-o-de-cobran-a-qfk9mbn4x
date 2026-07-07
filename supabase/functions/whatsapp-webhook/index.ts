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
