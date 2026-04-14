import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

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

    // Aqui integraria com a API da Meta / Typebot passando o payload com as variáveis do template
    // Exemplo de Payload que será disparado pelo backend:
    /*
    const payload = {
       messaging_product: "whatsapp",
       recipient_type: "individual",
       to: "55...",
       type: "template",
       template: { ... }
    }
    await fetch('https://graph.facebook.com/v23.0/..../messages', { ... })
    */

    // Simulando o tempo de processamento e resposta positiva da Meta/Typebot
    await new Promise((resolve) => setTimeout(resolve, 800))

    // Atualiza a ação para concluída após o disparo imediato
    await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actionId)

    return new Response(
      JSON.stringify({ success: true, message: `Disparo via ${tipoAcao} processado com sucesso!` }),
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
