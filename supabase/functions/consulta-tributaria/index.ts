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

    // Call shared client
    const result = await executeTribQuery(nomeQuery, parameters)

    return new Response(JSON.stringify(result), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        ...corsHeaders,
      },
    })
  } catch (err: any) {
    console.error('[consulta-tributaria error]:', err.message)
    return new Response(
      JSON.stringify({
        sucesso: false,
        dados: [],
        erro: {
          mensagem: err.message || 'Erro inesperado ao consultar a API tributária.',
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
