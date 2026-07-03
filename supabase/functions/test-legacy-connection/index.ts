import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST',
  'Access-Control-Allow-Headers': 'content-type, x-auth-token',
}

const BRIDGE_API_URL = 'https://v3rconsultoria.com.br/obter-debitos'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const bridgeApiKey = Deno.env.get('BRIDGE_API_KEY') || 'UmaChaveMuitoLongaEAlfanumericaAqui123!'

    const response = await fetch(BRIDGE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Auth-Token': bridgeApiKey,
      },
    })

    const data = await response.json()

    if (!response.ok) {
      return new Response(
        JSON.stringify({
          success: false,
          error: data?.error || data?.message || 'Erro na API ponte',
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      )
    }

    return new Response(JSON.stringify(data), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    })
  } catch (error: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message || 'Erro desconhecido',
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    )
  }
})
