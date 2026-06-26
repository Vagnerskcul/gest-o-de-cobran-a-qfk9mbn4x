import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createConnection } from 'npm:mysql2@3.9.7/promise'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, GET, OPTIONS, PUT, DELETE',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const host = Deno.env.get('LEGACY_DB_HOST') || 'Pcprojetos.com.br'
    const user = Deno.env.get('LEGACY_DB_USER') || 'pcprojet_vagner'
    const password = Deno.env.get('LEGACY_DB_PASSWORD') || 'Ourinhos102030'
    const database = Deno.env.get('LEGACY_DB_NAME') || 'pcprojet_bispd'

    const connection = await createConnection({
      host,
      user,
      password,
      database,
      connectTimeout: 15000,
    })

    await connection.ping()

    const [schemaRows] = await connection.query('DESCRIBE DEBITOSMESV')

    const [dataRows] = await connection.query('SELECT * FROM DEBITOSMESV LIMIT 100')

    await connection.end()

    return new Response(
      JSON.stringify({
        success: true,
        schema: schemaRows,
        data: dataRows,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 200,
      },
    )
  } catch (error: any) {
    const safeErrorMessage = (error.message || 'Erro desconhecido').replace(
      /Ourinhos102030|pcprojet_vagner|Pcprojetos\.com\.br/gi,
      '***',
    )

    return new Response(
      JSON.stringify({
        success: false,
        error: safeErrorMessage,
      }),
      {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        status: 500,
      },
    )
  }
})
