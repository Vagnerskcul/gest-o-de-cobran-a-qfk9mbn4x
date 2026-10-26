import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import { AssertivaClient, EnriquecimentoResultado } from '../_shared/assertiva-client.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? ''
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? ''
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Validar autenticação do usuário
    const authHeader = req.headers.get('Authorization')
    if (!authHeader) {
      return new Response(
        JSON.stringify({ error: 'Não autorizado: cabeçalho de autenticação ausente' }),
        {
          status: 401,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const token = authHeader.replace('Bearer ', '')
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser(token)
    if (authError || !user) {
      return new Response(JSON.stringify({ error: 'Token inválido ou expirado' }), {
        status: 401,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      })
    }

    const client = new AssertivaClient()

    // Endpoint /check-config: apenas verificar se credenciais estão no cofre
    const url = new URL(req.url)
    const action = url.searchParams.get('action') || 'enriquecer'

    if (action === 'check-config') {
      const configured = client.isConfigured()
      return new Response(
        JSON.stringify({
          configured,
          message: configured
            ? 'Integração Assertiva configurada e pronta para uso.'
            : 'Credenciais da Assertiva não configuradas no cofre (ASSERTIVA_CLIENT_ID e ASSERTIVA_CLIENT_SECRET).',
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    if (!client.isConfigured()) {
      return new Response(
        JSON.stringify({
          sucesso: false,
          error:
            'Credenciais da Assertiva não configuradas. Cadastre ASSERTIVA_CLIENT_ID e ASSERTIVA_CLIENT_SECRET nas configurações de segredos.',
          configPendente: true,
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const body = await req.json()
    // Itens: array de { crc?: number, documento: string, nome?: string }
    const items: Array<{ crc?: number; documento: string; nome?: string }> = body.items || []

    if (!items || items.length === 0) {
      return new Response(
        JSON.stringify({ erro: 'Nenhum documento/contribuinte fornecido para enriquecimento.' }),
        { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // Limitar o lote para segurança de rate-limit e timeout da edge function (máx 50 por chamada)
    const MAX_BATCH = 50
    const lote = items.slice(0, MAX_BATCH)

    const resultados: Array<{
      crc?: number
      documento: string
      sucesso: boolean
      telefonesEncontrados: number
      emailsEncontrados: number
      novosTelefones: string[]
      novosEmails: string[]
      erro?: string
    }> = []

    let totalConsultados = 0
    let totalEnriquecidos = 0
    let totalSemRetorno = 0
    let totalErros = 0

    // Processar os itens sequencialmente com pequeno intervalo para respeitar a API
    for (const item of lote) {
      totalConsultados++
      const cleanDoc = (item.documento || '').replace(/\D/g, '')

      if (!cleanDoc || (cleanDoc.length !== 11 && cleanDoc.length !== 14)) {
        resultados.push({
          crc: item.crc,
          documento: item.documento,
          sucesso: false,
          telefonesEncontrados: 0,
          emailsEncontrados: 0,
          novosTelefones: [],
          novosEmails: [],
          erro: 'Documento deve ser CPF (11 dígitos) ou CNPJ (14 dígitos)',
        })
        totalErros++
        continue
      }

      try {
        const enriquecimento: EnriquecimentoResultado = await client.enriquecerDocumento(cleanDoc)

        if (!enriquecimento.sucesso) {
          resultados.push({
            crc: item.crc,
            documento: cleanDoc,
            sucesso: false,
            telefonesEncontrados: 0,
            emailsEncontrados: 0,
            novosTelefones: [],
            novosEmails: [],
            erro: enriquecimento.erro || 'Falha na consulta',
          })
          totalErros++
          continue
        }

        const novosTelefones = enriquecimento.telefones
          .map((t) => t.telefoneCompleto || '')
          .filter(Boolean)
        const novosEmails = enriquecimento.emails.map((e) => e.email || '').filter(Boolean)

        const temDadosNovos = novosTelefones.length > 0 || novosEmails.length > 0

        if (!temDadosNovos) {
          totalSemRetorno++
        } else {
          totalEnriquecidos++

          // Se temos o CRC, persistir diretamente na tabela 'contatos' local
          if (item.crc) {
            // 1. Inserir telefones encontrados
            for (const tel of enriquecimento.telefones) {
              const telLimpo = tel.telefoneCompleto?.replace(/\D/g, '')
              if (telLimpo && telLimpo.length >= 10) {
                // Verificar se já existe esse contato
                const { data: existing } = await supabase
                  .from('contatos')
                  .select('id')
                  .eq('contribuinte_crc', item.crc)
                  .eq('valor', telLimpo)
                  .limit(1)

                if (!existing || existing.length === 0) {
                  await supabase.from('contatos').insert({
                    contribuinte_crc: item.crc,
                    tipo: 'Telefone',
                    valor: telLimpo,
                    origem: 'Assertiva',
                    tipo_vinculo: 'Titular',
                    classificacao: tel.tipo === 'Celular' ? 'Celular' : 'Fixo',
                    valido: true,
                  } as any)
                }
              }
            }

            // 2. Inserir e-mails encontrados
            for (const em of enriquecimento.emails) {
              const emailLimpo = em.email?.trim().toLowerCase()
              if (emailLimpo && emailLimpo.includes('@')) {
                const { data: existing } = await supabase
                  .from('contatos')
                  .select('id')
                  .eq('contribuinte_crc', item.crc)
                  .eq('valor', emailLimpo)
                  .limit(1)

                if (!existing || existing.length === 0) {
                  await supabase.from('contatos').insert({
                    contribuinte_crc: item.crc,
                    tipo: 'Email',
                    valor: emailLimpo,
                    origem: 'Assertiva',
                    tipo_vinculo: 'Titular',
                    classificacao: 'Principal',
                    valido: true,
                  } as any)
                }
              }
            }

            // 3. Atualizar também a tabela Contribuintes com Telefones e Email se estiverem vazios
            const { data: contrib } = await supabase
              .from('Contribuintes')
              .select('"Telefones", "Email"')
              .eq('CRC', item.crc)
              .single()

            if (contrib) {
              const updatePayload: Record<string, any> = {}
              if (
                (!contrib.Telefones || contrib.Telefones.trim() === '') &&
                novosTelefones.length > 0
              ) {
                updatePayload.Telefones = novosTelefones.slice(0, 3).join(', ')
              }
              if ((!contrib.Email || contrib.Email.trim() === '') && novosEmails.length > 0) {
                updatePayload.Email = novosEmails[0]
              }
              if (Object.keys(updatePayload).length > 0) {
                await supabase.from('Contribuintes').update(updatePayload).eq('CRC', item.crc)
              }
            }
          }
        }

        resultados.push({
          crc: item.crc,
          documento: cleanDoc,
          sucesso: true,
          telefonesEncontrados: novosTelefones.length,
          emailsEncontrados: novosEmails.length,
          novosTelefones,
          novosEmails,
        })
      } catch (err: any) {
        totalErros++
        resultados.push({
          crc: item.crc,
          documento: cleanDoc,
          sucesso: false,
          telefonesEncontrados: 0,
          emailsEncontrados: 0,
          novosTelefones: [],
          novosEmails: [],
          erro: err.message,
        })
      }
    }

    return new Response(
      JSON.stringify({
        sucesso: true,
        resumo: {
          totalConsultados,
          totalEnriquecidos,
          totalSemRetorno,
          totalErros,
        },
        resultados,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  } catch (error: any) {
    console.error('[assertiva-client] Erro inesperado:', error)
    return new Response(
      JSON.stringify({
        sucesso: false,
        error: error.message || 'Erro interno no servidor de enriquecimento',
      }),
      {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  }
})
