import 'jsr:@supabase/functions-js/edge-runtime.d.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

const BRIDGE_API_URL = 'https://api.v3rconsultoria.com.br/obter-debitos'

function parseErrorBody(
  body: string,
  status: number,
): { errorDetail: string; isMysqlError: boolean; cleanErrorMsg?: string } {
  if (!body) return { errorDetail: '', isMysqlError: false }

  const isHtml =
    body.trim().toLowerCase().startsWith('<!doctype html') ||
    body.trim().toLowerCase().startsWith('<html')

  if (status === 503 || isHtml) {
    return {
      errorDetail: 'O servidor de origem está ocupado. Tente novamente mais tarde.',
      isMysqlError: false,
      cleanErrorMsg: 'Bridge Temporariamente Indisponível (Erro 503)',
    }
  }

  try {
    const parsed = JSON.parse(body)
    const detailStr =
      parsed?.details ||
      parsed?.error ||
      parsed?.message ||
      parsed?.errorMessage ||
      (typeof parsed === 'string' ? parsed : JSON.stringify(parsed))
    const isMysqlError =
      detailStr.toLowerCase().includes('access denied') ||
      detailStr.toLowerCase().includes('mysql') ||
      detailStr.toLowerCase().includes('sql') ||
      detailStr.toLowerCase().includes('connection refused') ||
      detailStr.toLowerCase().includes("can't connect")

    return { errorDetail: String(detailStr), isMysqlError }
  } catch {
    const isMysqlError =
      body.toLowerCase().includes('access denied') ||
      body.toLowerCase().includes('mysql') ||
      body.toLowerCase().includes('connection refused')
    return { errorDetail: body, isMysqlError }
  }
}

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
          details:
            'A chave BRIDGE_API_KEY não foi encontrada nas variáveis de ambiente do Supabase. Configure-a em Project Settings → Edge Functions → Secrets.',
          statusCode: 500,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 500,
        },
      )
    }

    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), 30000)

    let response: Response
    try {
      response = await fetch(BRIDGE_API_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Auth-Token': bridgeApiKey,
        },
        body: JSON.stringify({ tabela: 'DEBITOSMESV', limit: 100, offset: 0 }),
        signal: controller.signal,
      })
    } catch (fetchError: any) {
      clearTimeout(timeoutId)
      const isTimeout =
        fetchError?.name === 'AbortError' ||
        (fetchError?.message && fetchError?.message.includes('Timeout'))
      return new Response(
        JSON.stringify({
          success: false,
          error: isTimeout
            ? 'Timeout: A API ponte demorou mais de 30 segundos para responder.'
            : 'Falha ao conectar com a API ponte. Verifique a conectividade de rede.',
          details: fetchError?.message || 'Erro de rede ao tentar acessar a API ponte.',
          statusCode: 503,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 503,
        },
      )
    }
    clearTimeout(timeoutId)

    if (!response.ok) {
      const errBody = await response.text().catch(() => '')
      const { errorDetail, isMysqlError, cleanErrorMsg } = parseErrorBody(errBody, response.status)

      let errorMsg = cleanErrorMsg || `Erro na API ponte (Status ${response.status})`

      if (!cleanErrorMsg) {
        if (response.status === 401) {
          errorMsg = '401 Unauthorized: Token de autenticação inválido ou ausente.'
        } else if (response.status === 403) {
          errorMsg = '403 Forbidden: Acesso negado pelo servidor ponte.'
        } else if (response.status >= 500) {
          if (isMysqlError) {
            errorMsg =
              'Erro no MySQL: O servidor ponte não conseguiu conectar ao banco de dados MySQL.'
          } else {
            errorMsg =
              'Erro no servidor ponte: O servidor não conseguiu processar a requisição ou conectar ao MySQL.'
          }
        }
      }

      const fullDetails = cleanErrorMsg
        ? errorDetail
        : errorDetail
          ? isMysqlError
            ? `Erro no MySQL: ${errorDetail}`
            : errorDetail
          : errBody || 'Sem detalhes adicionais do servidor.'

      return new Response(
        JSON.stringify({
          success: false,
          error: errorMsg,
          details: fullDetails,
          isMysqlError,
          statusCode: response.status,
        }),
        {
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          status: 200,
        },
      )
    }

    const data = await response.json()
    let records: any[] = data?.data || data?.records || (Array.isArray(data) ? data : [])

    if (Array.isArray(records) && records.length > 100) {
      records = records.slice(0, 100)
    }

    return new Response(
      JSON.stringify({
        success: true,
        data: records,
        total: records.length,
        sourceTotal: data?.total ?? records.length,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    )
  } catch (error: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: 'Erro inesperado na Edge Function.',
        details: error?.message || 'Erro desconhecido',
        statusCode: 500,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    )
  }
})
