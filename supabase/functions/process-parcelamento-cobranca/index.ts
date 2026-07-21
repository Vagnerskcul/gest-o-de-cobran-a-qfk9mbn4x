import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const sb = createClient(
      Deno.env.get('SUPABASE_URL')!,
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
    )

    const { data: rules } = await sb
      .from('rotinas_cobranca')
      .select('*')
      .eq('tipo', 'parcelamento')
      .eq('ativo', true)
      .maybeSingle()

    if (!rules || !rules.configuracao) {
      return new Response(
        JSON.stringify({ success: true, message: 'Nenhuma regra ativa encontrada', processed: 0 }),
        {
          headers: { 'Content-Type': 'application/json', ...corsHeaders },
        },
      )
    }

    const config = rules.configuracao
    const today = new Date()
    const results: any[] = []

    const triggers = [
      {
        key: 'pre_due',
        getConfig: () => config.pre_due,
        dateFilter: (days: number) => {
          const d = new Date(today)
          d.setDate(d.getDate() + days)
          return d.toISOString().split('T')[0]
        },
      },
      {
        key: 'due_date',
        getConfig: () => config.due_date,
        dateFilter: () => today.toISOString().split('T')[0],
      },
      {
        key: 'post_due',
        getConfig: () => config.post_due,
        dateFilter: (days: number) => {
          const d = new Date(today)
          d.setDate(d.getDate() - days)
          return d.toISOString().split('T')[0]
        },
      },
    ]

    for (const trigger of triggers) {
      const tConfig = trigger.getConfig()
      if (!tConfig?.enabled) continue

      const targetDate =
        trigger.key === 'due_date' ? trigger.dateFilter() : trigger.dateFilter(tConfig.days || 3)

      const { data: portions } = await sb
        .from('Debitos')
        .select('IdParcela, parcelamento_id, Vencto')
        .not('parcelamento_id', 'is', null)
        .eq('Vencto', targetDate)

      if (!portions || portions.length === 0) continue

      const paidPortions = new Set<number>()
      const { data: baixas } = await sb
        .from('baixas_debitos')
        .select('debito_id')
        .in(
          'debito_id',
          portions.map((p) => p.IdParcela),
        )

      baixas?.forEach((b) => paidPortions.add(b.debito_id))

      const unpaidPortions = portions.filter((p) => !paidPortions.has(p.IdParcela))
      if (unpaidPortions.length === 0) continue

      const parcelamentoIds = [...new Set(unpaidPortions.map((p) => p.parcelamento_id))]
      const { data: parcelamentos } = await sb
        .from('parcelamentos')
        .select('id, carteira_id')
        .in('id', parcelamentoIds)

      const parcelamentoMap = new Map<string, string>()
      parcelamentos?.forEach((p) => parcelamentoMap.set(p.id, p.carteira_id))

      for (const channel of tConfig.channels || []) {
        const templateId = tConfig.templates?.[channel]
        if (!templateId) continue

        const byCarteira = new Map<string, number[]>()
        unpaidPortions.forEach((p) => {
          const cartId = parcelamentoMap.get(p.parcelamento_id)
          if (!cartId) return
          const arr = byCarteira.get(cartId) || []
          arr.push(p.IdParcela)
          byCarteira.set(cartId, arr)
        })

        for (const [carteiraId, parcelaIds] of byCarteira) {
          const BATCH = 500
          for (let i = 0; i < parcelaIds.length; i += BATCH) {
            const chunk = parcelaIds.slice(i, i + BATCH)
            const { data: acao } = await sb
              .from('acoes_carteira')
              .insert({
                carteira_id: carteiraId,
                tipo_acao: channel,
                status: 'Em Andamento',
                template_id: templateId,
              })
              .select()
              .single()

            if (!acao) continue

            const acaoDebitos = chunk.map((id) => ({ acao_id: acao.id, debito_id: id }))
            await sb.from('acao_debitos').insert(acaoDebitos)

            try {
              await fetch(`${Deno.env.get('SUPABASE_URL')}/functions/v1/typebot-webhook`, {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json',
                  Authorization: `Bearer ${Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')}`,
                  apikey: Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!,
                },
                body: JSON.stringify({
                  actionId: acao.id,
                  carteiraId,
                  selectedIds: chunk,
                  tipoAcao: channel,
                  destinatario: 'principal',
                  filtroContatos: 'todos',
                  agrupamento: 'guia',
                }),
              })
            } catch (e) {
              console.error('Webhook invocation failed:', e)
            }

            results.push({ trigger: trigger.key, channel, count: chunk.length, acaoId: acao.id })
          }
        }
      }
    }

    return new Response(
      JSON.stringify({
        success: true,
        processed: results.length,
        details: results,
      }),
      {
        headers: { 'Content-Type': 'application/json', ...corsHeaders },
      },
    )
  } catch (err: any) {
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { 'Content-Type': 'application/json', ...corsHeaders },
    })
  }
})
