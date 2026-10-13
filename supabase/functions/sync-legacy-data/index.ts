// Removido - API-ponte descontinuada
Deno.serve((_req: Request) => {
  return new Response(
    JSON.stringify({
      success: false,
      message: 'Esta função foi descontinuada (API-ponte destruída conforme autorização).',
    }),
    { status: 410, headers: { 'Content-Type': 'application/json' } },
  )
})
