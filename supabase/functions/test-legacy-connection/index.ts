import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

const BRIDGE_API_URL = 'https://api.v3rconsultoria.com.br/obter-debitos'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const bridgeApiKey = Deno.env.get('BRIDGE_API_KEY')

    if (!bridgeApiKey) {
      return new Response(
        JSON.stringify({
          success: false,
          error: 'BRIDGE_API_KEY não configurada nos secrets do Supabase.',
          statusCode: 500,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      )
    }

    const response = await fetch(BRIDGE_API_URL, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Auth-Token': bridgeApiKey,
      },
    })

    if (!response.ok) {
      const errBody = await response.text().catch(() => '')
      let errorMsg = `Erro na API ponte (Status ${response.status})`

      if (response.status === 401) {
        errorMsg = '401 Unauthorized: Token de autenticação inválido ou ausente.'
      } else if (response.status === 403) {
        errorMsg = '403 Forbidden: Acesso negado pelo servidor ponte.'
      } else if (response.status >= 500) {
        errorMsg =
          'Erro no servidor ponte: O servidor não conseguiu processar a requisição ou conectar ao MySQL.'
      }

      return new Response(
        JSON.stringify({
          success: false,
          error: errorMsg,
          statusCode: response.status,
          details: errBody,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: response.status,
        },
      )
    }

    const data = await response.json()
    const records: any[] = data?.data || data?.records || (Array.isArray(data) ? data : [])

    return new Response(
      JSON.stringify({
        success: true,
        data: records,
        total: records.length,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    )
  } catch (error: any) {
    const isNetworkError =
      error?.message?.includes('fetch') ||
      error?.message?.includes('network') ||
      error?.message?.includes('connect')

    return new Response(
      JSON.stringify({
        success: false,
        error: isNetworkError
          ? 'Falha ao conectar com a API ponte. Verifique a conectividade de rede.'
          : error.message || 'Erro desconhecido',
        statusCode: 500,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    )
  }
})
