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

function toDate(val: any): string | null {
  if (val === null || val === undefined || val === '') return null
  const s = String(val).trim()
  return s === '' ? null : s
}

function pick(row: any, ...keys: string[]): any {
  for (const k of keys) {
    if (row[k] !== undefined && row[k] !== null && row[k] !== '') return row[k]
  }
  return null
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const doReset = body?.reset === true
    const batchOffset = Number(body?.batch_offset ?? 0)
    const batchSize = Number(body?.batch_size ?? 50)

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

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    if (doReset) {
      const { error: resetError } = await supabase.rpc('reset_debt_data')
      if (resetError) console.error('Reset error:', resetError.message)
    }

    const response = await fetch(BRIDGE_API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Auth-Token': bridgeApiKey },
    })

    if (!response.ok) {
      const errBody = await response.text().catch(() => '')
      return new Response(
        JSON.stringify({
          success: false,
          error: `Erro na API ponte (Status ${response.status})`,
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

    if (!Array.isArray(records) || records.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Nenhum registro encontrado para sincronização.',
          batch_processed: 0,
          total_records: 0,
          has_more: false,
          reset_performed: doReset,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 },
      )
    }

    const batch = records.slice(batchOffset, batchOffset + batchSize)
    const hasMore = batchOffset + batchSize < records.length

    if (batch.length === 0) {
      return new Response(
        JSON.stringify({
          success: true,
          message: 'Todos os registros já foram processados.',
          batch_processed: 0,
          total_records: records.length,
          has_more: false,
          reset_performed: doReset,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' }, status: 200 },
      )
    }

    const guiasSet = new Set<number>()
    const fisicosSet = new Set<number>()
    const tributoAbreviacoes = new Set<string>()

    for (const row of batch) {
      const idGuia = toNumber(pick(row, 'IDGUIA', 'IdGuia', 'idguia'))
      const idOrigem = toNumber(pick(row, 'IDORIGEM', 'IdOrigem', 'idorigem'))
      const docto = toStr(pick(row, 'DOCTO', 'Docto', 'docto'))
      if (idGuia) guiasSet.add(idGuia)
      if (idOrigem) fisicosSet.add(idOrigem)
      if (docto) tributoAbreviacoes.add(docto)
    }

    if (guiasSet.size > 0) {
      const { error } = await supabase.from('Guias').upsert(
        Array.from(guiasSet).map((id) => ({ IdGuia: id })),
        { onConflict: 'IdGuia' },
      )
      if (error) console.error('Guias upsert error:', error.message)
    }

    if (fisicosSet.size > 0) {
      const { error } = await supabase.from('Fisicos').upsert(
        Array.from(fisicosSet).map((id) => ({ IdFisico: id })),
        { onConflict: 'IdFisico' },
      )
      if (error) console.error('Fisicos upsert error:', error.message)
    }

    const tributoMap = new Map<string, number>()

    if (tributoAbreviacoes.size > 0) {
      const abreviacoes = Array.from(tributoAbreviacoes)
      const { data: existingTributos } = await supabase
        .from('Tributos')
        .select('IdTributo, Abreviacao')
        .in('Abreviacao', abreviacoes)

      if (existingTributos) {
        for (const t of existingTributos) {
          if (t.Abreviacao) tributoMap.set(t.Abreviacao, t.IdTributo)
        }
      }

      const missingAbrevs = abreviacoes.filter((a) => !tributoMap.has(a))
      if (missingAbrevs.length > 0) {
        const { data: maxData } = await supabase
          .from('Tributos')
          .select('IdTributo')
          .order('IdTributo', { ascending: false })
          .limit(1)
        let nextId = (maxData?.[0]?.IdTributo || 0) + 1
        const { data: inserted } = await supabase
          .from('Tributos')
          .upsert(
            missingAbrevs.map((abrev) => ({
              IdTributo: nextId++,
              Abreviacao: abrev,
              Descricao: abrev,
            })),
            { onConflict: 'IdTributo' },
          )
          .select('IdTributo, Abreviacao')
        if (inserted) {
          for (const t of inserted) {
            if (t.Abreviacao) tributoMap.set(t.Abreviacao, t.IdTributo)
          }
        }
      }
    }

    const debitosToUpsert = batch
      .map((row) => {
        const idParcela = toNumber(pick(row, 'IDPARCELA', 'IdParcela', 'idparcela'))
        const idGuia = toNumber(pick(row, 'IDGUIA', 'IdGuia', 'idguia'))
        const docto = toStr(pick(row, 'DOCTO', 'Docto', 'docto'))
        const setorOrigem = toStr(pick(row, 'SETORORIGEM', 'SetorOrigem', 'setororigem'))
        const codTributo = docto ? (tributoMap.get(docto) ?? null) : null

        if (docto && !codTributo) {
          console.warn(`Tributo não encontrado para DOCTO=${docto}, definindo CodTributo como NULL`)
        }

        return {
          IdParcela: idParcela,
          IdGuia: idGuia,
          SetorOrigem: setorOrigem,
          SetorDevedor: setorOrigem,
          IdOrigem: toNumber(pick(row, 'IDORIGEM', 'IdOrigem', 'idorigem')),
          Vencto: toDate(pick(row, 'VENCTO', 'Vencto', 'vencto')),
          VlrParcela: toNumber(pick(row, 'VLRPARCELA', 'VlrParcela', 'vlrparcela')) ?? 0,
          VlrOriginal: toNumber(pick(row, 'ORIGINAL', 'Original', 'original')) ?? 0,
          VlrCorrecao: toNumber(pick(row, 'CORRECAO', 'Correcao', 'correcao')) ?? 0,
          VlrJuros: toNumber(pick(row, 'JUROS', 'Juros', 'juros')) ?? 0,
          VlrMulta: toNumber(pick(row, 'MULTA', 'Multa', 'multa')) ?? 0,
          VlrHonorarios: toNumber(pick(row, 'HONORARIOS', 'Honorarios', 'honorarios')) ?? 0,
          Desconto: toNumber(pick(row, 'DESCONTO', 'Desconto', 'desconto')) ?? 0,
          VlrTotalGuia: toNumber(pick(row, 'TOTAL', 'Total', 'total')) ?? 0,
          DtCorrecao: toDate(pick(row, 'DTCORRECAO', 'DtCorrecao', 'dtcorrecao')),
          ExercicioLancto: toNumber(pick(row, 'EXERCICIO', 'Exercicio', 'exercicio')),
          CodTributo: codTributo,
          status: 'Aberto',
        }
      })
      .filter((d) => d.IdParcela !== null && d.IdGuia !== null)

    let importedCount = 0
    if (debitosToUpsert.length > 0) {
      const { error } = await supabase
        .from('Debitos')
        .upsert(debitosToUpsert, { onConflict: 'IdParcela' })
      if (error) {
        console.error('Debitos upsert error:', error.message)
      } else {
        importedCount = debitosToUpsert.length
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        message: `Lote processado: ${importedCount} registros.`,
        batch_processed: importedCount,
        total_records: records.length,
        batch_offset: batchOffset,
        has_more: hasMore,
        reset_performed: doReset,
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
