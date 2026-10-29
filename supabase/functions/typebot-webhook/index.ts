import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import {
  resolveVariableConsolidated,
  replaceVariablesConsolidated,
  consolidateViewRows,
  consolidateDebitos,
  groupDebitos,
  sanitizeMetaParameter,
} from '../_shared/consolidation.ts'
import {
  formatEmailText,
  renderCtaButtonsHtml,
  EmailCtaButton,
} from '../_shared/email-formatter.ts'

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

function formatPhone(phone: string): string {
  if (!phone) return ''
  let digits = phone.replace(/\D/g, '')
  if (digits.length === 10 || digits.length === 11) {
    digits = '55' + digits
  }
  return digits
}

async function sendWhatsAppMessage(token: string, phoneId: string, payload: any) {
  if (!token || !phoneId) return { ok: false, error: 'Tokens não configurados' }
  try {
    const res = await fetch(`https://graph.facebook.com/v18.0/${phoneId}/messages`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    })
    const data = await res.json()
    if (!res.ok)
      return { ok: false, error: data.error?.message || `Erro ${res.status}`, metaData: data }
    return { ok: true, metaData: data }
  } catch (err: any) {
    return { ok: false, error: err.message }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    const body = await req.json()
    const {
      actionId,
      carteiraId,
      selectedIds,
      tipoAcao,
      destinatario,
      filtroContatos,
      agrupamento,
      templateId,
      isManual,
      contribuinteCrc,
      contatosSelecionados,
      retryActionId,
      isTest,
      testDestination,
      testVariables,
    } = body

    if (isTest) {
      const { data: template, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('id', templateId)
        .single()
      if (error || !template) throw new Error('Template não encontrado')

      const testVars = testVariables || {}

      // Extrair variáveis ordenadas do texto ou fallback do array salvo
      let varNames: string[] = []
      if (template.texto_completo) {
        const regex = /\{\{\s*([\w-]+)\s*\}\}/g
        let match: RegExpExecArray | null
        while ((match = regex.exec(template.texto_completo)) !== null) {
          if (!varNames.includes(match[1])) {
            varNames.push(match[1])
          }
        }
      }
      if (varNames.length === 0 && Array.isArray(template.variaveis)) {
        varNames = template.variaveis
          .map((v: any) =>
            typeof v === 'string' ? v.replace(/^\{\{|\}\}$/g, '').trim() : String(v).trim(),
          )
          .filter(Boolean)
      }

      const components: any[] = []
      const headerType = String(template.header_type || '').toUpperCase()
      const headerMediaUrl = body.headerMediaUrl || template.header_media_url

      if (headerType === 'IMAGE' && headerMediaUrl) {
        components.push({
          type: 'header',
          parameters: [
            {
              type: 'image',
              image: { link: String(headerMediaUrl).trim() },
            },
          ],
        })
      }

      // Só adiciona body parameters se o template tiver variáveis
      if (varNames.length > 0) {
        const isNamedFormat =
          template.parameter_format === 'named' ||
          (template.parameter_format !== 'positional' &&
            template.nome_meta === 'refis_2026_cadastro')

        const testParameters = varNames.map((v: string) => {
          const paramObj: any = {
            type: 'text',
            text: sanitizeMetaParameter(String(testVars[v] ?? 'Teste')),
          }
          if (isNamedFormat) {
            paramObj.parameter_name = v
          }
          return paramObj
        })
        components.push({ type: 'body', parameters: testParameters })
      }

      const templatePayload: any = {
        name: template.nome_meta,
        language: { code: 'pt_BR' },
      }
      if (components.length > 0) {
        templatePayload.components = components
      }

      const payload = {
        messaging_product: 'whatsapp',
        recipient_type: 'individual',
        to: formatPhone(String(testDestination || '')),
        type: 'template',
        template: templatePayload,
      }

      const WHATSAPP_API_TOKEN = Deno.env.get('WHATSAPP_API_TOKEN')
      const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

      if (!WHATSAPP_API_TOKEN || !WHATSAPP_PHONE_NUMBER_ID) {
        await supabase.from('disparos_meta').insert({
          telefone_destino: formatPhone(testDestination),
          status: 'Teste',
          payload_enviado: payload,
          mensagem_erro: 'Simulação (Tokens não configurados)',
        })
        return new Response(
          JSON.stringify({
            success: true,
            message: 'Simulação de teste (tokens não configurados)',
            payload,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        )
      }

      try {
        const metaRes = await fetch(
          `https://graph.facebook.com/v18.0/${WHATSAPP_PHONE_NUMBER_ID}/messages`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${WHATSAPP_API_TOKEN}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify(payload),
          },
        )
        const metaData = await metaRes.json()
        await supabase.from('disparos_meta').insert({
          telefone_destino: formatPhone(testDestination),
          status: metaRes.ok ? 'Teste_Enviado' : 'Teste_Erro',
          payload_enviado: payload,
          mensagem_erro: metaRes.ok ? null : JSON.stringify(metaData),
        })
        if (!metaRes.ok) {
          return new Response(
            JSON.stringify({
              success: false,
              error: metaData.error?.message || `Meta API Error (${metaRes.status})`,
              metaResponse: metaData,
              payload,
            }),
            {
              status: 200,
              headers: { ...corsHeaders, 'Content-Type': 'application/json' },
            },
          )
        }
        return new Response(
          JSON.stringify({
            success: true,
            message: 'Teste enviado com sucesso',
            payload,
            metaData,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        )
      } catch (err: any) {
        return new Response(JSON.stringify({ success: false, error: err.message, payload }), {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        })
      }
    }

    const actualActionId = actionId || retryActionId
    if (!actualActionId) throw new Error('Action ID is required')

    const { data: acao, error: acaoError } = await supabase
      .from('acoes_carteira')
      .select('*')
      .eq('id', actualActionId)
      .single()
    if (acaoError || !acao) throw new Error('Ação não encontrada')
    if (!acao.carteira_id) throw new Error('Ação sem carteira associada')

    const tempId = templateId || acao.template_id
    if (!tempId) throw new Error('Template não definido')

    const channel = tipoAcao || acao.tipo_acao

    let template: any
    if (channel === 'WhatsApp') {
      const { data, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      if (error || !data) throw new Error('Template não encontrado')
      template = data
    } else if (channel === 'Email') {
      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      if (error || !data) throw new Error('Template não encontrado')
      template = data
    } else if (channel === 'SMS') {
      const { data, error } = await supabase
        .from('sms_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      if (error || !data) throw new Error('Template não encontrado')
      template = data
    } else {
      throw new Error(`Canal não suportado: ${channel}`)
    }

    if (!template) throw new Error('Template não encontrado')

    const mapping = template.mapeamento_variaveis || {}
    const variables = template.variaveis || []

    let parcelasToProcess: (number | string)[] = Array.isArray(selectedIds) ? selectedIds : []
    if (retryActionId && parcelasToProcess.length === 0) {
      const { data: acaoDebitos, error: adError } = await supabase
        .from('acao_debitos')
        .select('debito_id')
        .eq('acao_id', retryActionId)
      if (adError) throw new Error('Erro ao buscar débitos da ação: ' + adError.message)
      if (acaoDebitos) parcelasToProcess = acaoDebitos.map((ad: any) => ad.debito_id)
    }

    const WHATSAPP_API_TOKEN = Deno.env.get('WHATSAPP_API_TOKEN')
    const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

    if (!parcelasToProcess || parcelasToProcess.length === 0) {
      await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)
      return new Response(
        JSON.stringify({ success: true, processed: 0, message: 'Nenhuma parcela para processar' }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const numericIds = parcelasToProcess
      .map((id: any) => (typeof id === 'number' ? id : parseInt(String(id), 10)))
      .filter((id: number) => !isNaN(id))

    if (numericIds.length === 0) {
      await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)
      return new Response(
        JSON.stringify({ success: true, processed: 0, message: 'Nenhum ID válido para processar' }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    const CHUNK = 500
    const allDebitos: any[] = []
    const allContribuintes: any[] = []
    const allFisicos: any[] = []
    const allTributos: any[] = []

    for (let i = 0; i < numericIds.length; i += CHUNK) {
      const chunk = numericIds.slice(i, i + CHUNK)
      const { data: debitosChunk, error: debitosError } = await supabase
        .from('Debitos')
        .select('*')
        .in('IdParcela', chunk)
      if (debitosError) throw new Error('Erro ao buscar débitos: ' + debitosError.message)

      if (debitosChunk && debitosChunk.length > 0) {
        // Dynamic fallback: resolve missing IdDevedor from Fisico_outros
        const missingDevedorFisicos = debitosChunk
          .filter((d) => d.IdDevedor == null && d.IdOrigem != null)
          .map((d) => d.IdOrigem)
        if (missingDevedorFisicos.length > 0) {
          const { data: fos } = await supabase
            .from('Fisico_outros')
            .select('IdFisico, Crc, EhPrincipal, DtSaida')
            .in('IdFisico', missingDevedorFisicos)
          if (fos && fos.length > 0) {
            const foMap = new Map<number, number>()
            for (const fo of fos) {
              if (fo.Crc && !fo.DtSaida && fo.IdFisico) {
                const isPrincipal = ['S', 'SIM', '1', 'TRUE', 'P', 'PRINCIPAL'].includes(
                  String(fo.EhPrincipal || '')
                    .trim()
                    .toUpperCase(),
                )
                if (isPrincipal || !foMap.has(fo.IdFisico)) {
                  foMap.set(fo.IdFisico, fo.Crc)
                }
              }
            }
            for (const d of debitosChunk) {
              if (d.IdDevedor == null && d.IdOrigem != null && foMap.has(d.IdOrigem)) {
                d.IdDevedor = foMap.get(d.IdOrigem)
              }
            }
          }
        }

        allDebitos.push(...debitosChunk)
        const crcSet = new Set<number>()
        const fisicoSet = new Set<number>()
        const tributoSet = new Set<number>()
        for (const d of debitosChunk) {
          if (d.IdDevedor != null) crcSet.add(d.IdDevedor)
          if (d.IdOrigem != null) fisicoSet.add(d.IdOrigem)
          if (d.CodTributo != null) tributoSet.add(d.CodTributo)
        }
        const crcs = Array.from(crcSet)
        const fisicos = Array.from(fisicoSet)
        const tributos = Array.from(tributoSet)
        if (crcs.length > 0) {
          const { data: contribs } = await supabase
            .from('Contribuintes')
            .select('*')
            .in('CRC', crcs)
          if (contribs) allContribuintes.push(...contribs)
        }
        if (fisicos.length > 0) {
          const { data: fis } = await supabase.from('Fisicos').select('*').in('IdFisico', fisicos)
          if (fis) allFisicos.push(...fis)
        }
        if (tributos.length > 0) {
          const { data: tribs } = await supabase
            .from('Tributos')
            .select('*')
            .in('IdTributo', tributos)
          if (tribs) allTributos.push(...tribs)
        }
      }
    }

    const contribuinteMap = new Map<number, any>()
    for (const c of allContribuintes) contribuinteMap.set(c.CRC, c)
    const fisicoMap = new Map<number, any>()
    for (const f of allFisicos) fisicoMap.set(f.IdFisico, f)
    const tributoMap = new Map<number, any>()
    for (const t of allTributos) tributoMap.set(t.IdTributo, t)

    const debitos = allDebitos.map((d) => ({
      ...d,
      Contribuintes: d.IdDevedor != null ? contribuinteMap.get(d.IdDevedor) || null : null,
      Fisicos: d.IdOrigem != null ? fisicoMap.get(d.IdOrigem) || null : null,
      Tributos: d.CodTributo != null ? tributoMap.get(d.CodTributo) || null : null,
    }))

    if (debitos.length === 0) {
      await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)
      return new Response(
        JSON.stringify({ success: true, processed: 0, message: 'Nenhum débito encontrado' }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    // === CONSOLIDATION: Group debitos and fetch aggregated view data ===
    const groupMode = agrupamento || 'guia'
    const groups = groupDebitos(debitos, groupMode)

    const MAT_VIEW = 'view_debitos_agrupados'
    const groupViewData = new Map<string, any>()

    // Always fetch by IdGuia to ensure we only aggregate SELECTED debitos
    const guiaSet = new Set<number>()
    for (const g of groups) {
      if (g.idGuia != null) guiaSet.add(g.idGuia)
    }
    const guiaArray = Array.from(guiaSet)

    for (let i = 0; i < guiaArray.length; i += CHUNK) {
      const chunk = guiaArray.slice(i, i + CHUNK)
      const { data: viewData } = await (supabase as any)
        .from(MAT_VIEW)
        .select('*')
        .eq('carteira_id', acao.carteira_id)
        .in('IdGuia', chunk)
      if (!viewData) continue

      if (groupMode === 'cadastro') {
        const byCrc = new Map<number, any[]>()
        for (const v of viewData) {
          if (v.CRC != null) {
            if (!byCrc.has(v.CRC)) byCrc.set(v.CRC, [])
            byCrc.get(v.CRC)!.push(v)
          }
        }
        for (const [crc, rows] of byCrc) {
          groupViewData.set(`crc_${crc}`, consolidateViewRows(rows))
        }
      } else if (groupMode === 'inscricao') {
        const byOrigem = new Map<number, any[]>()
        for (const v of viewData) {
          if (v.IdOrigem != null) {
            if (!byOrigem.has(v.IdOrigem)) byOrigem.set(v.IdOrigem, [])
            byOrigem.get(v.IdOrigem)!.push(v)
          }
        }
        for (const [origem, rows] of byOrigem) {
          groupViewData.set(`insc_${origem}`, consolidateViewRows(rows))
        }
      } else {
        const byGuia = new Map<number, any[]>()
        for (const v of viewData) {
          if (v.IdGuia != null) {
            if (!byGuia.has(v.IdGuia)) byGuia.set(v.IdGuia, [])
            byGuia.get(v.IdGuia)!.push(v)
          }
        }
        for (const [guia, rows] of byGuia) {
          groupViewData.set(`guia_${guia}`, consolidateViewRows(rows))
        }
      }
    }

    for (const group of groups) {
      if (!groupViewData.has(group.key)) {
        const fallback = consolidateDebitos(group.debitos)
        if (fallback) groupViewData.set(group.key, fallback)
      }
    }

    if (groupMode === 'cadastro' || groupMode === 'inscricao') {
      const fieldId = groupMode === 'cadastro' ? 'IdDevedor' : 'IdOrigem'
      const idSet = new Set<number>()
      for (const g of groups) {
        const idVal = groupMode === 'cadastro' ? g.idDevedor : g.debitos[0]?.IdOrigem
        if (idVal != null) idSet.add(idVal)
      }
      const idArray = Array.from(idSet)

      const aggregatedTotals = new Map<
        number,
        {
          vlr_total: number
          vlr_original: number
          vlr_juros: number
          vlr_multa: number
          vlr_correcao: number
          vlr_honorarios: number
        }
      >()

      for (let i = 0; i < idArray.length; i += CHUNK) {
        const chunk = idArray.slice(i, i + CHUNK)
        const { data: allRows } = await (supabase as any)
          .from(MAT_VIEW)
          .select(
            `${fieldId}, vlr_total, vlr_original, vlr_juros, vlr_multa, vlr_correcao, vlr_honorarios`,
          )
          .eq('carteira_id', acao.carteira_id)
          .in(fieldId, chunk)

        if (allRows) {
          for (const row of allRows) {
            const id = row[fieldId]
            if (id == null) continue
            const existing = aggregatedTotals.get(id) || {
              vlr_total: 0,
              vlr_original: 0,
              vlr_juros: 0,
              vlr_multa: 0,
              vlr_correcao: 0,
              vlr_honorarios: 0,
            }
            existing.vlr_total += Number(row.vlr_total) || 0
            existing.vlr_original += Number(row.vlr_original) || 0
            existing.vlr_juros += Number(row.vlr_juros) || 0
            existing.vlr_multa += Number(row.vlr_multa) || 0
            existing.vlr_correcao += Number(row.vlr_correcao) || 0
            existing.vlr_honorarios += Number(row.vlr_honorarios) || 0
            aggregatedTotals.set(id, existing)
          }
        }
      }

      for (const group of groups) {
        const idVal = groupMode === 'cadastro' ? group.idDevedor : group.debitos[0]?.IdOrigem
        if (idVal == null) continue
        const totals = aggregatedTotals.get(idVal)
        if (!totals) continue
        const viewRow = groupViewData.get(group.key)
        if (viewRow) {
          viewRow.vlr_total = totals.vlr_total
          viewRow.vlr_original = totals.vlr_original
          viewRow.vlr_juros = totals.vlr_juros
          viewRow.vlr_multa = totals.vlr_multa
          viewRow.vlr_correcao = totals.vlr_correcao
          viewRow.vlr_honorarios = totals.vlr_honorarios
        }
      }
    }

    const origemSet = new Set<number>()
    for (const g of groups) {
      const origemVal = g.debitos[0]?.IdOrigem
      if (origemVal != null) origemSet.add(origemVal)
    }
    const origemArray = Array.from(origemSet)

    const cadastroTotals = new Map<number, number>()

    for (let i = 0; i < origemArray.length; i += CHUNK) {
      const chunk = origemArray.slice(i, i + CHUNK)
      const { data: origemRows } = await (supabase as any)
        .from('view_debitos_consolidado_cadastro')
        .select('IdOrigem, vlr_total')
        .eq('carteira_id', acao.carteira_id)
        .in('IdOrigem', chunk)

      if (origemRows) {
        for (const row of origemRows) {
          const id = row.IdOrigem
          if (id == null) continue
          cadastroTotals.set(id, Number(row.vlr_total || 0))
        }
      }
    }

    for (const group of groups) {
      const origemVal = group.debitos[0]?.IdOrigem

      const exercicios = new Set<string>()
      for (const d of group.debitos) {
        if (d.ExercicioLancto) exercicios.add(String(d.ExercicioLancto))
      }
      const exerciciosStr = Array.from(exercicios).sort().join(', ')

      const viewRow = groupViewData.get(group.key)
      if (viewRow) {
        if (origemVal != null) {
          const total = cadastroTotals.get(origemVal)
          viewRow.valor_total_cadastro = total != null ? total : viewRow.vlr_total || 0
        }
        viewRow.ExercicioLanctoStr = exerciciosStr
      }
      if (group.debitos[0]) {
        group.debitos[0].ExercicioLanctoStr = exerciciosStr
      }
    }

    // === DISPATCH: One message per group per contact ===
    const disparosToInsert: any[] = []
    const dispatchTasks: (() => Promise<void>)[] = []

    const processDestino = (viewRow: any, groupDebitos: any[], destino: string) => {
      const debitoFallback = groupDebitos[0]
      let payload: any = {}
      let isValid = true
      let errorMsg = ''

      if (channel === 'WhatsApp' || channel === 'SMS') {
        if (destino.length < 12 || destino.length > 13) {
          isValid = false
          errorMsg = 'Número inválido. O formato deve conter DDI+DDD+Número.'
        }
      } else if (channel === 'Email') {
        if (!destino.includes('@')) {
          isValid = false
          errorMsg = 'E-mail inválido'
        }
      }

      if (channel === 'WhatsApp' && isValid) {
        const components: any[] = []
        const headerType = String(template.header_type || '').toUpperCase()
        const headerMediaUrl = template.header_media_url

        if (headerType === 'IMAGE' && headerMediaUrl) {
          components.push({
            type: 'header',
            parameters: [
              {
                type: 'image',
                image: { link: String(headerMediaUrl).trim() },
              },
            ],
          })
        }

        // Extrair variáveis ordenadas do texto ou fallback do array salvo
        let varNames: string[] = []
        if (template.texto_completo) {
          const regex = /\{\{\s*([\w-]+)\s*\}\}/g
          let match: RegExpExecArray | null
          while ((match = regex.exec(template.texto_completo)) !== null) {
            if (!varNames.includes(match[1])) {
              varNames.push(match[1])
            }
          }
        }
        if (varNames.length === 0 && Array.isArray(template.variaveis)) {
          varNames = template.variaveis
            .map((v: any) =>
              typeof v === 'string' ? v.replace(/^\{\{|\}\}$/g, '').trim() : String(v).trim(),
            )
            .filter(Boolean)
        }

        if (varNames.length > 0) {
          const isNamedFormat =
            template.parameter_format === 'named' ||
            (template.parameter_format !== 'positional' &&
              template.nome_meta === 'refis_2026_cadastro')

          components.push({
            type: 'body',
            parameters: varNames.map((v: string) => {
              const paramObj: any = {
                type: 'text',
                text: sanitizeMetaParameter(
                  String(resolveVariableConsolidated(mapping, v, viewRow, debitoFallback)),
                ),
              }
              if (isNamedFormat) {
                paramObj.parameter_name = v
              }
              return paramObj
            }),
          })
        }

        const templatePayload: any = {
          name: template.nome_meta,
          language: { code: 'pt_BR' },
        }
        if (components.length > 0) {
          templatePayload.components = components
        }

        payload = {
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: destino,
          type: 'template',
          template: templatePayload,
        }
        dispatchTasks.push(async () => {
          const sendResult = await sendWhatsAppMessage(
            WHATSAPP_API_TOKEN || '',
            WHATSAPP_PHONE_NUMBER_ID || '',
            payload,
          )
          const metaId = sendResult.metaData?.messages?.[0]?.id || null
          const errMsg = sendResult.ok
            ? null
            : sendResult.metaData
              ? JSON.stringify(sendResult.metaData)
              : sendResult.error
          const status = sendResult.ok ? 'Enviado' : 'Erro'
          const d = groupDebitos[0]
          disparosToInsert.push({
            acao_id: actualActionId,
            debito_id: d.IdParcela,
            contribuinte_crc: d.IdDevedor,
            telefone_destino: destino,
            status,
            payload_enviado: payload,
            mensagem_erro: errMsg,
            meta_message_id: metaId,
            carteira_id: acao.carteira_id,
          })
        })
      } else if (channel === 'SMS' && isValid) {
        payload = {
          to: destino,
          text: replaceVariablesConsolidated(template.texto, mapping, viewRow, debitoFallback),
        }
        const d = groupDebitos[0]
        disparosToInsert.push({
          acao_id: actualActionId,
          debito_id: d.IdParcela,
          contribuinte_crc: d.IdDevedor,
          telefone_destino: destino,
          status: 'Enviado',
          payload_enviado: payload,
          mensagem_erro: null,
          carteira_id: acao.carteira_id,
        })
      } else if (channel === 'Email' && isValid) {
        const bodyReplaced = replaceVariablesConsolidated(
          template.corpo,
          mapping,
          viewRow,
          debitoFallback,
        )
        const signatureReplaced = template.rodape_assinatura
          ? replaceVariablesConsolidated(
              template.rodape_assinatura,
              mapping,
              viewRow,
              debitoFallback,
            )
          : null
        const ctaButtons: EmailCtaButton[] = Array.isArray(template.cta_buttons)
          ? template.cta_buttons
          : []
        const ctaHtml = renderCtaButtonsHtml(ctaButtons)
        const formattedBodyHtml = formatEmailText(bodyReplaced)
        const combinedBodyHtml = ctaHtml ? `${formattedBodyHtml}\n${ctaHtml}` : formattedBodyHtml

        payload = {
          to: destino,
          subject: replaceVariablesConsolidated(template.assunto, mapping, viewRow, debitoFallback),
          body: bodyReplaced,
          body_html: combinedBodyHtml,
          cabecalho_url: template.cabecalho_url || null,
          rodape_assinatura: signatureReplaced,
          rodape_assinatura_html: signatureReplaced ? formatEmailText(signatureReplaced) : null,
          attachment_url: template.attachment_url || null,
          attachment_name: template.attachment_name || null,
          cta_buttons: ctaButtons,
        }
        const d = groupDebitos[0]
        disparosToInsert.push({
          acao_id: actualActionId,
          debito_id: d.IdParcela,
          contribuinte_crc: d.IdDevedor,
          telefone_destino: destino,
          status: 'Enviado',
          payload_enviado: payload,
          mensagem_erro: null,
          carteira_id: acao.carteira_id,
        })
      } else {
        const d = groupDebitos[0]
        disparosToInsert.push({
          acao_id: actualActionId,
          debito_id: d.IdParcela,
          contribuinte_crc: d.IdDevedor,
          telefone_destino: destino,
          status: 'Invalido',
          payload_enviado: null,
          mensagem_erro: errorMsg,
          carteira_id: acao.carteira_id,
        })
      }
    }

    if (isManual && contatosSelecionados && contatosSelecionados.length > 0) {
      for (const group of groups) {
        const viewRow = groupViewData.get(group.key)
        for (const contato of contatosSelecionados) {
          const formattedContato = channel === 'Email' ? contato.trim() : formatPhone(contato)
          if (!formattedContato) continue
          processDestino(viewRow, group.debitos, formattedContato)
        }
      }
    } else {
      for (const group of groups) {
        const viewRow = groupViewData.get(group.key)
        const debitoFallback = group.debitos[0]
        const crc = debitoFallback.IdDevedor

        let destinos: string[] = []
        if (crc) {
          const { data: contatos } = await supabase
            .from('contatos')
            .select('*')
            .eq('contribuinte_crc', crc)

          if (contatos && contatos.length > 0) {
            destinos = contatos
              .filter((c: any) => (channel === 'Email' ? c.tipo === 'email' : c.tipo !== 'email'))
              .map((c: any) => (channel === 'Email' ? c.valor.trim() : formatPhone(c.valor)))
              .filter(Boolean)
          }
        }

        if (destinos.length === 0) {
          if (channel === 'Email' && debitoFallback.Contribuintes?.Email) {
            destinos = debitoFallback.Contribuintes.Email.split(/[,;/]/)
              .map((e: string) => e.trim())
              .filter(Boolean)
          } else if (channel !== 'Email' && debitoFallback.Contribuintes?.Telefones) {
            destinos = debitoFallback.Contribuintes.Telefones.split(/[,;/]/)
              .map((t: string) => formatPhone(t))
              .filter(Boolean)
          }
        }

        if (destinos.length === 0) {
          const d = group.debitos[0]
          disparosToInsert.push({
            acao_id: actualActionId,
            debito_id: d.IdParcela,
            contribuinte_crc: d.IdDevedor,
            telefone_destino: null,
            status: channel === 'Email' ? 'Sem_Email' : 'Sem_Telefone',
            payload_enviado: null,
            mensagem_erro: 'Nenhum contato encontrado',
            carteira_id: acao.carteira_id,
          })
          continue
        }

        const uniqueDestinos = Array.from(new Set(destinos))
        for (const destino of uniqueDestinos) {
          processDestino(viewRow, group.debitos, destino)
        }
      }
    }

    const CONCURRENCY = 20
    for (let i = 0; i < dispatchTasks.length; i += CONCURRENCY) {
      const chunkTasks = dispatchTasks.slice(i, i + CONCURRENCY)
      await Promise.all(chunkTasks.map((t) => t()))
    }

    if (disparosToInsert.length > 0) {
      const chunkSize = 500
      for (let i = 0; i < disparosToInsert.length; i += chunkSize) {
        const { error: insertError } = await supabase
          .from('disparos_meta')
          .insert(disparosToInsert.slice(i, i + chunkSize))
        if (insertError) console.error('Error inserting disparos batch:', insertError)
      }
    }

    await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)

    return new Response(
      JSON.stringify({ success: true, processed: disparosToInsert.length, groups: groups.length }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  } catch (err: any) {
    console.error('Typebot webhook error:', err)
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
