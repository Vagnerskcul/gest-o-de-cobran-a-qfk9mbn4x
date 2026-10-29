import { serve } from 'https://deno.land/std@0.168.0/http/server.ts'
import { createClient } from 'https://esm.sh/@supabase/supabase-js@2'
import {
  AssertivaClient,
  EnriquecimentoResultado,
  AssertivaTelefoneNormalizado,
  AssertivaEmailNormalizado,
} from '../_shared/assertiva-client.ts'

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
            'Credenciais da Assertiva não configuradas. Cadastre ASSERTIVA_CLIENT_ID e ASSERTIVA_CLIENT_SECRET no cofre de segredos.',
          configPendente: true,
        }),
        {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const body = await req.json()

    // =========================================================================
    // AÇÃO MANUAL: MAIS-TELEFONES (REGRA 1 e 3)
    // Chamada manual explícita para UM cadastro com protocolo da consulta anterior
    // =========================================================================
    if (action === 'mais-telefones') {
      const { crc, documento, protocolo, nome } = body
      const cleanDoc = String(documento || '').replace(/\D/g, '')

      if (!cleanDoc || !protocolo) {
        return new Response(
          JSON.stringify({
            sucesso: false,
            error: 'Documento e Protocolo são obrigatórios para a consulta MaisTelefones.',
          }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      console.log(
        `[Assertiva] Executando ação manual MaisTelefones para doc=${cleanDoc} protocolo=${protocolo}`,
      )
      const resultado = await client.enriquecerMaisTelefones(cleanDoc, protocolo, nome)

      if (!resultado.sucesso) {
        return new Response(
          JSON.stringify({
            sucesso: false,
            error: resultado.erro || 'Falha na consulta MaisTelefones.',
          }),
          { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
        )
      }

      // Persistir no banco com origem 'Assertiva - MaisTelefones'
      const gravados = await persistirEnriquecimento({
        supabase,
        crc: crc ? Number(crc) : undefined,
        cleanDoc,
        resultado,
        origemPadrao: 'Assertiva - MaisTelefones',
      })

      return new Response(
        JSON.stringify({
          sucesso: true,
          resultado,
          gravados,
        }),
        { status: 200, headers: { ...corsHeaders, 'Content-Type': 'application/json' } },
      )
    }

    // =========================================================================
    // FLUXO PADRÃO: LOCALIZECPF / LOCALIZECNPJ (em lote ou individual)
    // REGRA 1: NUNCA chama MaisTelefones automaticamente!
    // =========================================================================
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
      protocolo?: string
      telefonesEncontrados: number
      emailsEncontrados: number
      novosTelefones: string[]
      novosEmails: string[]
      dadosCadastrais?: any
      divergenciaNome?: boolean
      obitoProvavel?: boolean
      situacaoCadastral?: string
      erro?: string
    }> = []

    let totalConsultados = 0
    let totalEnriquecidos = 0
    let totalSemRetorno = 0
    let totalErros = 0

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
        const enriquecimento: EnriquecimentoResultado = await client.enriquecerDocumento(
          cleanDoc,
          item.nome,
        )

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

        // Persistir contatos, dados cadastrais e endereço (Regras 2, 3, 4, 5, 6)
        const persistido = await persistirEnriquecimento({
          supabase,
          crc: item.crc,
          cleanDoc,
          resultado: enriquecimento,
          origemPadrao: 'Assertiva',
          nomeLocal: item.nome,
        })

        const temDadosNovos =
          enriquecimento.telefones.length > 0 ||
          enriquecimento.emails.length > 0 ||
          Boolean(enriquecimento.dadosCadastrais)

        if (!temDadosNovos) {
          totalSemRetorno++
        } else {
          totalEnriquecidos++
        }

        resultados.push({
          crc: item.crc,
          documento: cleanDoc,
          sucesso: true,
          protocolo: enriquecimento.protocolo,
          telefonesEncontrados: enriquecimento.telefones.length,
          emailsEncontrados: enriquecimento.emails.length,
          novosTelefones: persistido.novosTelefones,
          novosEmails: persistido.novosEmails,
          dadosCadastrais: enriquecimento.dadosCadastrais,
          divergenciaNome: enriquecimento.dadosCadastrais?.divergenciaNome,
          obitoProvavel: enriquecimento.dadosCadastrais?.obitoProvavel,
          situacaoCadastral: enriquecimento.dadosCadastrais?.situacaoCadastral,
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

/**
 * Função auxiliar que persiste dados do enriquecimento respeitando todas as regras:
 * - Regra 2: Telefones com valor limpo, classificacao 'Celular'/'Fixo', whatsapp boolean,
 *   tipo_vinculo 'Titular'/'Terceiro', naoPerturbe -> valido=false, operadora, hotphone, ultimoContato.
 * - Regra 3: E-mails gravados na tabela contatos com origem adequada.
 * - Regra 4: dadosCadastrais salvos em Contribuintes (situacao_cadastral, obito_provavel, data_situacao_cadastral, divergencia).
 * - Regra 5: endereco[0] somente se o contribuinte estiver sem endereço local.
 * - Regra 6: Deduplicação por CRC + valor.
 */
async function persistirEnriquecimento(params: {
  supabase: any
  crc?: number
  cleanDoc: string
  resultado: EnriquecimentoResultado
  origemPadrao: string
  nomeLocal?: string
}): Promise<{ novosTelefones: string[]; novosEmails: string[] }> {
  const { supabase, crc, cleanDoc, resultado, origemPadrao, nomeLocal } = params
  const novosTelefones: string[] = []
  const novosEmails: string[] = []

  // Se não temos CRC diretamente, tentar resolver pelo CPF/CNPJ
  let targetCrc = crc
  if (!targetCrc && cleanDoc) {
    const { data: contrib } = await supabase
      .from('Contribuintes')
      .select('"CRC"')
      .ilike('CgcCpf', `%${cleanDoc}%`)
      .limit(1)
      .maybeSingle()
    if (contrib?.CRC) {
      targetCrc = Number(contrib.CRC)
    }
  }

  if (!targetCrc) {
    return { novosTelefones, novosEmails }
  }

  // 1. DEDUPLICAÇÃO E INSERÇÃO DE TELEFONES (Regra 2 e Regra 6)
  for (const tel of resultado.telefones) {
    const telLimpo = tel.telefoneCompleto?.replace(/\D/g, '')
    if (telLimpo && telLimpo.length >= 10) {
      // Verificar se já existe esse contato para este CRC
      const { data: existing } = await supabase
        .from('contatos')
        .select('id')
        .eq('contribuinte_crc', targetCrc)
        .eq('valor', telLimpo)
        .limit(1)

      if (!existing || existing.length === 0) {
        const payloadInsert: Record<string, any> = {
          contribuinte_crc: targetCrc,
          tipo: tel.classificacao === 'Celular' ? 'telefone_celular' : 'telefone_fixo',
          valor: telLimpo,
          origem: tel.origem || origemPadrao,
          tipo_vinculo: tel.tipoVinculo || 'Titular',
          classificacao: tel.classificacao, // 'Celular' ou 'Fixo'
          whatsapp: tel.whatsapp,
          valido: tel.valido, // false quando naoPerturbe == true
          nao_perturbe: tel.naoPerturbe,
          hotphone: tel.hotphone,
          operadora: tel.operadora || null,
          ultimo_contato: tel.ultimoContato || null,
          principal: false,
        }

        const { error: insErr } = await supabase.from('contatos').insert(payloadInsert)
        if (!insErr) {
          novosTelefones.push(telLimpo)
        } else {
          console.warn(
            `[Assertiva] Erro ao inserir telefone ${telLimpo} CRC ${targetCrc}:`,
            insErr.message,
          )
        }
      }
    }
  }

  // 2. DEDUPLICAÇÃO E INSERÇÃO DE E-MAILS (Regra 3 e Regra 6)
  for (const em of resultado.emails) {
    const emailLimpo = em.email?.trim().toLowerCase()
    if (emailLimpo && emailLimpo.includes('@')) {
      const { data: existing } = await supabase
        .from('contatos')
        .select('id')
        .eq('contribuinte_crc', targetCrc)
        .eq('valor', emailLimpo)
        .limit(1)

      if (!existing || existing.length === 0) {
        const payloadInsert: Record<string, any> = {
          contribuinte_crc: targetCrc,
          tipo: 'email',
          valor: emailLimpo,
          origem: em.origem || origemPadrao,
          tipo_vinculo: 'Titular',
          classificacao: em.classificacao || 'Principal',
          valido: true,
          principal: false,
        }

        const { error: insErr } = await supabase.from('contatos').insert(payloadInsert)
        if (!insErr) {
          novosEmails.push(emailLimpo)
        } else {
          console.warn(
            `[Assertiva] Erro ao inserir email ${emailLimpo} CRC ${targetCrc}:`,
            insErr.message,
          )
        }
      }
    }
  }

  // 3. ATUALIZAR CONTRIBUINTE: DADOS CADASTRAIS (Regra 4) E PROTOCOLO
  const updateContrib: Record<string, any> = {
    assertiva_consultado_em: new Date().toISOString(),
  }

  if (resultado.protocolo) {
    updateContrib.assertiva_ultimo_protocolo = resultado.protocolo
  }

  if (resultado.dadosCadastrais) {
    const cad = resultado.dadosCadastrais
    if (cad.situacaoCadastral) updateContrib.situacao_cadastral = cad.situacaoCadastral
    if (cad.dataSituacaoCadastral) updateContrib.data_situacao_cadastral = cad.dataSituacaoCadastral
    updateContrib.obito_provavel = Boolean(cad.obitoProvavel)
    updateContrib.assertiva_dados_cadastrais = cad.raw || cad

    if (cad.divergenciaNome && cad.nome) {
      updateContrib.assertiva_divergencia_nome = `Divergência detectada: local "${nomeLocal || ''}" vs Assertiva "${cad.nome}"`
    } else {
      updateContrib.assertiva_divergencia_nome = null
    }
  }

  // 4. ATUALIZAR TELEFONES E EMAIL RESUMO DO CONTRIBUINTE (apenas se vazios)
  const { data: currentContrib } = await supabase
    .from('Contribuintes')
    .select('"Telefones", "Email"')
    .eq('CRC', targetCrc)
    .maybeSingle()

  if (currentContrib) {
    if (
      (!currentContrib.Telefones || currentContrib.Telefones.trim() === '') &&
      novosTelefones.length > 0
    ) {
      updateContrib.Telefones = novosTelefones.slice(0, 3).join(', ')
    }
    if ((!currentContrib.Email || currentContrib.Email.trim() === '') && novosEmails.length > 0) {
      updateContrib.Email = novosEmails[0]
    }
  }

  if (Object.keys(updateContrib).length > 0) {
    await supabase.from('Contribuintes').update(updateContrib).eq('CRC', targetCrc)
  }

  // 5. REGRA 5: ATUALIZAR ENDEREÇO SOMENTE SE O CONTRIBUINTE ESTIVER SEM ENDEREÇO LOCAL PREENCHIDO
  if (resultado.endereco && (resultado.endereco.logradouro || resultado.endereco.cidade)) {
    try {
      // Verificar se há registro em Fisicos associado a este CRC
      const { data: fisicoVinc } = await supabase
        .from('Fisico_outros')
        .select('"IdFisico", Fisicos("IdFisico", "ImovelEndereco", "ImovelCep", "ImovelBairro")')
        .eq('Crc', targetCrc)
        .limit(1)
        .maybeSingle()

      if (fisicoVinc && fisicoVinc.Fisicos) {
        const fis = fisicoVinc.Fisicos as any
        const semEndereco =
          !fis.ImovelEndereco || fis.ImovelEndereco.trim() === '' || fis.ImovelEndereco === 'N/I'
        if (semEndereco) {
          const endFormatado = `${resultado.endereco.logradouro || ''}${
            resultado.endereco.numero ? `, ${resultado.endereco.numero}` : ''
          }${resultado.endereco.complemento ? ` - ${resultado.endereco.complemento}` : ''}`.trim()

          await supabase
            .from('Fisicos')
            .update({
              ImovelEndereco: endFormatado || undefined,
              ImovelCep: resultado.endereco.cep || undefined,
              ImovelBairro: resultado.endereco.bairro || undefined,
            })
            .eq('IdFisico', fis.IdFisico)
        }
      }
    } catch (e) {
      console.warn('[Assertiva] Falha ao verificar/atualizar endereço em Fisicos:', e)
    }
  }

  return { novosTelefones, novosEmails }
}
