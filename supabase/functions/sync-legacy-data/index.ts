import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers':
    'authorization, x-client-info, x-supabase-client-platform, apikey, content-type',
}

const BRIDGE_API_URL = 'https://api.v3rconsultoria.com.br/obter-debitos'

function toNumber(val: any): number | null {
  if (val === null || val === undefined || val === '') return null
  const n = Number(val)
  return isNaN(n) ? null : n
}

function toStr(val: any): string | null {
  if (val === null || val === undefined) return null
  const s = String(val).trim()
  return s === '' ? null : s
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
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 },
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
      let errorMsg = 'Erro na API ponte'
      let statusCode = response.status
      if (response.status === 401) {
        errorMsg = '401 Unauthorized: Token de autenticação inválido ou ausente.'
      } else if (response.status >= 500) {
        errorMsg = '500 Internal Server Error: O servidor ponte não conseguiu conectar ao MySQL.'
      }
      return new Response(
        JSON.stringify({
          success: false,
          error: errorMsg,
          statusCode,
          details: errBody,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: statusCode },
      )
    }

    const data = await response.json()
    const records: any[] = data?.data || data?.records || (Array.isArray(data) ? data : [])

    if (!Array.isArray(records) || records.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Nenhum registro encontrado para sincronização.',
          imported: 0,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 },
      )
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    const contribuintesMap = new Map<number, any>()
    const tributosMap = new Map<number, any>()
    const fisicosMap = new Map<number, any>()
    const debitosToUpsert: any[] = []

    for (const row of records) {
      const crc = toNumber(row.CRC ?? row.crc ?? row.IdDevedor)
      if (crc && !contribuintesMap.has(crc)) {
        contribuintesMap.set(crc, {
          CRC: crc,
          Nome: toStr(row.Nome ?? row.nome),
          TpPessoa: toStr(row.TpPessoa ?? row.tp_pessoa),
          CgcCpf: toStr(row.CgcCpf ?? row.cgc_cpf ?? row.CpfCnpj ?? row.CPF),
          Email: toStr(row.Email ?? row.email),
          Telefones: toStr(row.Telefones ?? row.telefones),
        })
      }

      const codTributo = toNumber(row.CodTributo ?? row.cod_tributo ?? row.IdTributo)
      if (codTributo && !tributosMap.has(codTributo)) {
        tributosMap.set(codTributo, {
          IdTributo: codTributo,
          Abreviacao: toStr(row.Abreviacao ?? row.abreviacao),
          Descricao: toStr(row.DescricaoTributo ?? row.descricao_tributo ?? row.Descricao),
        })
      }

      const idOrigem = toNumber(row.IdOrigem ?? row.id_origem ?? row.IdFisico)
      if (idOrigem && !fisicosMap.has(idOrigem)) {
        fisicosMap.set(idOrigem, {
          IdFisico: idOrigem,
          Inscricao: toStr(row.Inscricao ?? row.inscricao),
          ImovelEndereco: toStr(row.ImovelEndereco ?? row.imovel_endereco ?? row.Endereco),
          ImovelCep: toStr(row.ImovelCep ?? row.imovel_cep ?? row.Cep),
          ImovelBairro: toStr(row.ImovelBairro ?? row.imovel_bairro ?? row.Bairro),
          ImovelQuadra: toStr(row.ImovelQuadra ?? row.imovel_quadra),
          ImovelLotes: toStr(row.ImovelLotes ?? row.imovel_lotes),
          SituacaoFisico: toStr(row.SituacaoFisico ?? row.situacao_fisico),
          Matricula: toStr(row.Matricula ?? row.matricula),
          CodZona: toStr(row.CodZona ?? row.cod_zona),
        })
      }

      const idGuia = toNumber(row.IdGuia ?? row.id_guia)
      if (idGuia) {
        debitosToUpsert.push({
          IdGuia: idGuia,
          SetorOrigem: toStr(row.SetorOrigem ?? row.setor_origem),
          IdOrigem: idOrigem,
          CodTributo: codTributo,
          ExercicioLancto: toNumber(row.ExercicioLancto ?? row.Exercicio ?? row.exercicio),
          SetorDevedor: toStr(row.SetorDevedor ?? row.setor_devedor),
          IdDevedor: toNumber(row.IdDevedor),
          VlrJuros: toNumber(row.VlrJuros ?? row.vlr_juros) ?? 0,
          VlrMulta: toNumber(row.VlrMulta ?? row.vlr_multa) ?? 0,
          VlrTotalGuia: toNumber(row.VlrTotalGuia ?? row.vlr_total_guia) ?? 0,
          VlrOriginal: toNumber(row.VlrOriginal ?? row.vlr_original) ?? 0,
          VlrCorrecao: toNumber(row.VlrCorrecao ?? row.vlr_correcao) ?? 0,
          VlrHonorarios: toNumber(row.VlrHonorarios ?? row.vlr_honorarios) ?? 0,
          status: 'Aberto',
        })
      }
    }

    let importedCount = 0
    const CHUNK = 500

    if (contribuintesMap.size > 0) {
      const items = Array.from(contribuintesMap.values())
      for (let i = 0; i < items.length; i += CHUNK) {
        const { error } = await supabase
          .from('Contribuintes')
          .upsert(items.slice(i, i + CHUNK), { onConflict: 'CRC' })
        if (error) console.error('Contribuintes upsert error:', error.message)
      }
    }

    if (tributosMap.size > 0) {
      const items = Array.from(tributosMap.values())
      const { error } = await supabase.from('Tributos').upsert(items, { onConflict: 'IdTributo' })
      if (error) console.error('Tributos upsert error:', error.message)
    }

    if (fisicosMap.size > 0) {
      const items = Array.from(fisicosMap.values())
      for (let i = 0; i < items.length; i += CHUNK) {
        const { error } = await supabase
          .from('Fisicos')
          .upsert(items.slice(i, i + CHUNK), { onConflict: 'IdFisico' })
        if (error) console.error('Fisicos upsert error:', error.message)
      }
    }

    for (let i = 0; i < debitosToUpsert.length; i += CHUNK) {
      const chunk = debitosToUpsert.slice(i, i + CHUNK)
      const { error } = await supabase.from('Debitos').upsert(chunk, { onConflict: 'IdGuia' })
      if (error) console.error('Debitos upsert error:', error.message)
      importedCount += chunk.length
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `${importedCount} registros sincronizados com sucesso.`,
        imported: importedCount,
        total: records.length,
        contribuintes: contribuintesMap.size,
        fisicos: fisicosMap.size,
        tributos: tributosMap.size,
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 },
    )
  } catch (error: any) {
    return new Response(
      JSON.stringify({
        success: false,
        error: error.message || 'Erro desconhecido durante a sincronização.',
      }),
      { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 500 },
    )
  }
})
