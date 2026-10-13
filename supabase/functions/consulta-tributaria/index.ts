import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { corsHeaders } from '../_shared/cors.ts'
import { executeTribQuery, TribQueryParam } from '../_shared/trib-client.ts'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    if (req.method !== 'POST') {
      return new Response(
        JSON.stringify({
          sucesso: false,
          dados: [],
          erro: { mensagem: 'Método não permitido. Utilize POST.' },
        }),
        { status: 405, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
      )
    }

    const body = await req.json().catch(() => ({}))
    const { nomeQuery, parameters } = body as {
      nomeQuery?: string
      parameters?: TribQueryParam[]
    }

    if (!nomeQuery) {
      return new Response(
        JSON.stringify({
          sucesso: false,
          dados: [],
          erro: { mensagem: 'O campo "nomeQuery" é obrigatório.' },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
      )
    }

    if (!Array.isArray(parameters)) {
      return new Response(
        JSON.stringify({
          sucesso: false,
          dados: [],
          erro: { mensagem: 'O campo "parameters" deve ser um array.' },
        }),
        { status: 400, headers: { 'Content-Type': 'application/json', ...corsHeaders } },
      )
    }

    const result = await executeTribQuery(nomeQuery, parameters)

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...corsHeaders,
      },
    })
  } catch (err: any) {
    console.error('[consulta-tributaria error]:', err?.message)
    const rawMsg = String(err?.message || '')
    let userMsg = rawMsg || 'Erro inesperado ao consultar a API tributária.'

    // Friendly translation if error was thrown unhandled
    if (
      rawMsg.includes('invalid peer certificate') ||
      rawMsg.includes('Expired') ||
      rawMsg.includes('certificate has expired') ||
      rawMsg.includes('CertExpired')
    ) {
      userMsg =
        'Falha de conexão segura com o servidor tributário da Prefeitura de Ourinhos: o certificado SSL/TLS do servidor expirou. A prefeitura precisa renovar o certificado.'
    } else if (rawMsg.includes('UnknownIssuer') || rawMsg.includes('invalid peer certificate')) {
      userMsg =
        'Falha de validação TLS com o servidor tributário da prefeitura (cadeia de certificados incompleta ou não confiável).'
    }

    return new Response(
      JSON.stringify({
        sucesso: false,
        dados: [],
        erro: {
          codigo: 'TLS_OR_REQUEST_ERROR',
          mensagem: userMsg,
          detalhes: rawMsg,
        },
      }),
      {
        status: 200, // Return 200 with sucesso: false as per requirement format
        headers: {
          'Content-Type': 'application/json',
          ...corsHeaders,
        },
      },
    )
  }
})
