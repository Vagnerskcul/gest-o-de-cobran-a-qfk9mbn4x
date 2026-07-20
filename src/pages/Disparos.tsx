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
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { DisparosSummaryCards } from '@/components/DisparosSummaryCards'
import { DisparosBatchManager } from '@/components/DisparosBatchManager'
import { DisparosDebtHistory } from '@/components/DisparosDebtHistory'
import { cn } from '@/lib/utils'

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
  const [channel, setChannel] = useState<string>('all')
  const [section, setSection] = useState<string>('lotes')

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

      if (!acoesData || acoesData.length === 0) {
        setDisparos([])
        setAcaoDebitos([])
        setLoading(false)
        setIsRefreshing(false)
        return
      }

      const acaoIds = acoesData.map((a) => a.id)

      const [carteiraRes, dispRes] = await Promise.all([
        supabase.from('carteiras').select('*').eq('id', carteiraId).single(),
        supabase
          .from('disparos_meta')
          .select(`*, Contribuintes ( Nome, CgcCpf ), Debitos ( IdGuia )`)
          .in('acao_id', acaoIds)
          .order('created_at', { ascending: false }),
      ])

      if (carteiraRes.data) setCarteira(carteiraRes.data)
      setDisparos(dispRes.data || [])
      setLoading(false)
      setIsRefreshing(false)
    },
    [carteiraId],
  )

  useEffect(() => {
    load()
    const intervalId = setInterval(() => load(true), 5000)
    return () => clearInterval(intervalId)
  }, [load])

  const filteredAcoes = useMemo(() => {
    if (channel === 'all') return acoes
    return acoes.filter((a) => a.tipo_acao === channel)
  }, [acoes, channel])

  const uniqueDisparos = useMemo(() => {
    const ids = new Set(filteredAcoes.map((a) => a.id))
    const baseDisparos = disparos.filter((d) => ids.has(d.acao_id))

    const seen = new Set<string>()
    return baseDisparos.filter((d) => {
      if (d.meta_message_id) {
        if (seen.has(d.meta_message_id)) return false
        seen.add(d.meta_message_id)
        return true
      }

      const keyId =
        carteira?.tipo_agrupamento === 'contribuinte'
          ? d.contribuinte_crc
          : d.Debitos?.IdGuia || d.debito_id

      const key = `${d.acao_id}-${d.telefone_destino || 'sem-tel'}-${keyId}-${d.status}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  }, [disparos, filteredAcoes, carteira?.tipo_agrupamento])

  const stats = useMemo(
    () => ({
      total: uniqueDisparos.length,
      processando: uniqueDisparos.filter((d) => d.status === 'Processando').length,
      enviado: uniqueDisparos.filter((d) => d.status === 'Enviado').length,
      entregue: uniqueDisparos.filter((d) => d.status === 'Entregue').length,
      lido: uniqueDisparos.filter((d) => d.status === 'Lido').length,
      erro: uniqueDisparos.filter((d) => d.status === 'Erro').length,
      invalido: uniqueDisparos.filter((d) => d.status === 'Invalido').length,
      sem_telefone: uniqueDisparos.filter((d) => d.status === 'Sem_Telefone').length,
      sem_email: uniqueDisparos.filter((d) => d.status === 'Sem_Email').length,
    }),
    [uniqueDisparos],
  )

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <Loader2 className="animate-spin w-6 h-6 mr-2" /> Carregando disparos...
      </div>
    )
  }

  if (!carteiraId) {
    return (
      <div className="flex flex-col h-full items-center justify-center text-muted-foreground bg-[#F9FAFB] p-6">
        <AlertCircle className="w-12 h-12 mb-4 text-slate-300" />
        <h3 className="text-lg font-medium text-slate-700 mb-2">Selecione uma Carteira</h3>
        <p className="text-sm text-slate-500 mb-6 text-center max-w-md">
          Escolha uma das carteiras disponíveis para acompanhar o histórico e os status dos
          disparos.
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
  }

  const channels = [
    { value: 'all', label: 'Todos', icon: Layers },
    { value: 'WhatsApp', label: 'WhatsApp', icon: MessageSquare },
    { value: 'Email', label: 'E-mail', icon: Mail },
    { value: 'SMS', label: 'SMS', icon: Phone },
  ]

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div>
          <Link
            to={carteiraId ? `/wallets/${carteiraId}` : '/wallets'}
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            <span>Voltar para a Carteira</span>
          </Link>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            Dashboard de Disparos
            {isRefreshing && stats.processando > 0 && (
              <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
            )}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Acompanhamento de campanhas de comunicação multi-canal em tempo real.
          </p>
        </div>
        <div className="flex gap-1 bg-slate-100 p-1 rounded-lg shrink-0">
          {channels.map((ch) => (
            <button
              key={ch.value}
              onClick={() => setChannel(ch.value)}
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

      <div className="p-6 w-full flex-1 flex flex-col min-h-0 overflow-y-auto gap-6">
        <DisparosSummaryCards stats={stats} />

        <div className="flex items-center gap-2 shrink-0">
          <Badge variant="outline" className="text-xs">
            {filteredAcoes.length} lotes • {uniqueDisparos.length} mensagens efetivas
          </Badge>
        </div>

        <Tabs value={section} onValueChange={setSection} className="flex-1 flex flex-col min-h-0">
          <TabsList className="w-fit">
            <TabsTrigger value="lotes" className="text-xs">
              Lotes
            </TabsTrigger>
            <TabsTrigger value="debitos" className="text-xs">
              Histórico por Débito
            </TabsTrigger>
          </TabsList>
          <TabsContent value="lotes" className="flex-1 flex flex-col min-h-0 mt-4 w-full">
            <DisparosBatchManager
              acoes={filteredAcoes}
              disparos={uniqueDisparos}
              carteiraId={carteiraId}
              onRefresh={() => load(true)}
            />
          </TabsContent>
          <TabsContent value="debitos" className="flex-1 flex flex-col min-h-0 mt-4 w-full">
            <DisparosDebtHistory
              disparos={uniqueDisparos}
              tipoAgrupamento={carteira?.tipo_agrupamento || 'guia'}
            />
          </TabsContent>
        </Tabs>
      </div>
    </div>
  )
}
