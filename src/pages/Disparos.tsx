import { useEffect, useState, useCallback, useMemo } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, AlertCircle, Loader2, MessageSquare, Mail, Phone, Layers } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { DisparosSummaryCards } from '@/components/DisparosSummaryCards'
import { DisparosBatchManager } from '@/components/DisparosBatchManager'
import { DisparosDebtHistory } from '@/components/DisparosDebtHistory'
import { calcStats, deduplicateDisparos } from '@/lib/disparos-utils'
import { cn } from '@/lib/utils'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

export default function Disparos() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const carteiraId = searchParams.get('carteiraId')
  const [carteira, setCarteira] = useState<any>(null)
  const [acoes, setAcoes] = useState<any[]>([])
  const [disparos, setDisparos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [carteirasOpts, setCarteirasOpts] = useState<any[]>([])
  const [channel, setChannel] = useState('all')
  const [selectedBatch, setSelectedBatch] = useState<any | null>(null)

  useEffect(() => {
    if (!carteiraId) {
      supabase
        .from('carteiras')
        .select('id, nome')
        .order('created_at', { ascending: false })
        .then(({ data }) => setCarteirasOpts(data || []))
    }
  }, [carteiraId])

  const load = useCallback(
    async (isSilent = false) => {
      if (!carteiraId) {
        setLoading(false)
        return
      }
      if (!isSilent) setLoading(true)
      else setIsRefreshing(true)
      const { data: acoesData } = await supabase
        .from('acoes_carteira')
        .select('*')
        .eq('carteira_id', carteiraId)
        .order('created_at', { ascending: false })
      setAcoes(acoesData || [])
      if (!acoesData?.length) {
        setDisparos([])
        setLoading(false)
        setIsRefreshing(false)
        return
      }
      const acaoIds = acoesData.map((a) => a.id)
      const [carteiraRes, dispRes] = await Promise.all([
        supabase.from('carteiras').select('*').eq('id', carteiraId).single(),
        (supabase as any)
          .from('disparos_meta')
          .select(`
            *,
            Contribuintes ( Nome, CgcCpf ),
            carteira_itens ( id, id_origem, setor_origem, total_debito )
          `)
          .in('acao_id', acaoIds)
          .order('created_at', { ascending: false }),
      ])
      if (carteiraRes.data) setCarteira(carteiraRes.data)
      let list = dispRes.data || []
      // Se houver disparos vinculados diretamente à carteira
      const { data: dispCarteira } = await (supabase as any)
        .from('disparos_meta')
        .select(`
          *,
          Contribuintes ( Nome, CgcCpf ),
          carteira_itens ( id, id_origem, setor_origem, total_debito )
        `)
        .eq('carteira_id', carteiraId)
        .order('created_at', { ascending: false })
      if (dispCarteira) {
        for (const d of dispCarteira) {
          if (!list.some((existing: any) => existing.id === d.id)) {
            list.push(d)
          }
        }
      }
      setDisparos(list)
      setLoading(false)
      setIsRefreshing(false)
    },
    [carteiraId],
  )

  useEffect(() => {
    load()
    // Atualiza a cada 30 s e só com a aba visível (antes: a cada 5 s, mesmo em segundo plano)
    const id = setInterval(() => {
      if (document.visibilityState === 'visible') load(true)
    }, 30_000)
    return () => clearInterval(id)
  }, [load])

  const tipoAgrupamento = carteira?.tipo_agrupamento || 'guia'
  const filteredAcoes = useMemo(
    () => (channel === 'all' ? acoes : acoes.filter((a) => a.tipo_acao === channel)),
    [acoes, channel],
  )
  const channelDisparos = useMemo(() => {
    const ids = new Set(filteredAcoes.map((a) => a.id))
    const raw = disparos.filter((d) => ids.has(d.acao_id))
    return deduplicateDisparos(raw, tipoAgrupamento)
  }, [disparos, filteredAcoes, tipoAgrupamento])

  const stats = useMemo(
    () => calcStats(channelDisparos, tipoAgrupamento),
    [channelDisparos, tipoAgrupamento],
  )

  const batchDisparos = useMemo(
    () => (selectedBatch ? channelDisparos.filter((d) => d.acao_id === selectedBatch.id) : []),
    [channelDisparos, selectedBatch],
  )

  if (loading)
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <Loader2 className="animate-spin w-6 h-6 mr-2" /> Carregando disparos...
      </div>
    )

  if (!carteiraId)
    return (
      <div className="flex flex-col h-full items-center justify-center text-muted-foreground bg-[#F9FAFB] p-6">
        <AlertCircle className="w-12 h-12 mb-4 text-slate-300" />
        <h3 className="text-lg font-medium text-slate-700 mb-2">Selecione uma Carteira</h3>
        <p className="text-sm text-slate-500 mb-6 text-center max-w-md">
          Escolha uma carteira para acompanhar os disparos.
        </p>
        <div className="w-full max-w-xs">
          <Select onValueChange={(val) => navigate(`/disparos?carteiraId=${val}`)}>
            <SelectTrigger>
              <SelectValue placeholder="Selecionar Carteira..." />
            </SelectTrigger>
            <SelectContent>
              {carteirasOpts.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    )

  const channels = [
    { value: 'all', label: 'Todos', icon: Layers },
    { value: 'WhatsApp', label: 'WhatsApp', icon: MessageSquare },
    { value: 'Email', label: 'E-mail', icon: Mail },
    { value: 'SMS', label: 'SMS', icon: Phone },
  ]

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border px-4 py-3 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-3 shrink-0">
        <div>
          <Link
            to={`/wallets/${carteiraId}`}
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-1"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Voltar para a Carteira
          </Link>
          <h2 className="text-xl font-bold tracking-tight text-foreground flex items-center gap-2">
            Dashboard de Disparos
            {isRefreshing && stats.processando > 0 && (
              <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
            )}
          </h2>
        </div>
        <div className="flex gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
          {channels.map((ch) => (
            <button
              key={ch.value}
              onClick={() => {
                setChannel(ch.value)
                setSelectedBatch(null)
              }}
              className={cn(
                'flex items-center gap-1.5 px-3 py-1.5 rounded-md text-sm font-medium transition-colors',
                channel === ch.value
                  ? 'bg-white text-primary shadow-sm'
                  : 'text-slate-600 hover:text-slate-900',
              )}
            >
              <ch.icon className="w-3.5 h-3.5" />
              {ch.label}
            </button>
          ))}
        </div>
      </div>

      <div className="px-4 pt-3 shrink-0">
        <DisparosSummaryCards stats={stats} />
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {selectedBatch ? (
          <div className="flex flex-col gap-3 h-full">
            <div className="flex items-center justify-between shrink-0">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setSelectedBatch(null)}
                className="text-sm"
              >
                <ArrowLeft className="w-4 h-4 mr-1" /> Voltar para Lotes
              </Button>
              <div className="flex items-center gap-2">
                <Badge variant="outline" className="text-xs">
                  {selectedBatch.tipo_acao}
                </Badge>
                <Badge
                  variant="outline"
                  className={cn(
                    'text-xs',
                    selectedBatch.status === 'Concluída'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : selectedBatch.status === 'Em Andamento'
                        ? 'bg-blue-50 text-blue-700 border-blue-200'
                        : 'bg-amber-50 text-amber-700 border-amber-200',
                  )}
                >
                  {selectedBatch.status}
                </Badge>
                <span className="text-xs text-muted-foreground">
                  {format(new Date(selectedBatch.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                </span>
              </div>
            </div>
            <div className="flex-1 min-h-0">
              <DisparosDebtHistory disparos={batchDisparos} tipoAgrupamento={tipoAgrupamento} />
            </div>
          </div>
        ) : (
          <DisparosBatchManager
            acoes={filteredAcoes}
            disparos={channelDisparos}
            carteiraId={carteiraId}
            onRefresh={() => load(true)}
            onSelectBatch={setSelectedBatch}
          />
        )}
      </div>
    </div>
  )
}
