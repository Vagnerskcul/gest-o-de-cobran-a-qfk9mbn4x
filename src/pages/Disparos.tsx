import { useEffect, useState, useCallback } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, CheckCircle2, XCircle, AlertCircle, PhoneOff, Loader2 } from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'

export default function Disparos() {
  const [searchParams] = useSearchParams()
  const carteiraId = searchParams.get('carteiraId')
  const [disparos, setDisparos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [carteirasOpts, setCarteirasOpts] = useState<any[]>([])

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

      const { data: acoes } = await supabase
        .from('acoes_carteira')
        .select('id')
        .eq('carteira_id', carteiraId)

      if (!acoes || acoes.length === 0) {
        setDisparos([])
        setLoading(false)
        setIsRefreshing(false)
        return
      }

      const acaoIds = acoes.map((a) => a.id)

      const { data, error } = await supabase
        .from('disparos_meta')
        .select(`
        *,
        Contribuintes ( Nome, CgcCpf )
      `)
        .in('acao_id', acaoIds)
        .order('created_at', { ascending: false })

      if (error) {
        console.error('Erro ao carregar disparos:', error)
      }

      setDisparos(data || [])
      setLoading(false)
      setIsRefreshing(false)
    },
    [carteiraId],
  )

  useEffect(() => {
    load()
    // Poll every 5 seconds to update processing status automatically
    const intervalId = setInterval(() => {
      load(true)
    }, 5000)

    return () => clearInterval(intervalId)
  }, [load])

  const stats = {
    total: disparos.length,
    processando: disparos.filter((d) => d.status === 'Processando').length,
    entregue: disparos.filter((d) => d.status === 'Entregue').length,
    erro: disparos.filter((d) => d.status === 'Erro').length,
    invalido: disparos.filter((d) => d.status === 'Invalido').length,
    sem_telefone: disparos.filter((d) => d.status === 'Sem_Telefone').length,
  }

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
          Escolha uma das carteiras disponíveis para acompanhar o histórico e os status dos disparos
          de mensagens.
        </p>
        <div className="w-full max-w-xs">
          <Select onValueChange={(val) => (window.location.href = `/disparos?carteiraId=${val}`)}>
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

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Link
            to={carteiraId ? `/wallets/${carteiraId}` : '/wallets'}
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Voltar para a Carteira
          </Link>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            Acompanhamento de Disparos
            {isRefreshing && stats.processando > 0 && (
              <Loader2 className="w-4 h-4 text-muted-foreground animate-spin" />
            )}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Histórico de envio de mensagens via Meta API para os débitos desta carteira.
          </p>
        </div>
      </div>

      <div className="p-6 w-full flex-1 flex flex-col min-h-0">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6 shrink-0">
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-muted-foreground uppercase font-semibold">
              Total Disparos
            </span>
            <span className="text-lg font-bold text-slate-800">{stats.total}</span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-blue-600 uppercase font-semibold flex items-center gap-1">
              <Loader2 className="w-3.5 h-3.5" /> Processando
            </span>
            <span className="text-lg font-bold text-slate-800">{stats.processando}</span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-emerald-600 uppercase font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Entregues
            </span>
            <span className="text-lg font-bold text-slate-800">{stats.entregue}</span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-destructive uppercase font-semibold flex items-center gap-1">
              <XCircle className="w-3.5 h-3.5" /> Com Erro
            </span>
            <span className="text-lg font-bold text-slate-800">{stats.erro}</span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-amber-600 uppercase font-semibold flex items-center gap-1">
              <AlertCircle className="w-3.5 h-3.5" /> Inválidos
            </span>
            <span className="text-lg font-bold text-slate-800">{stats.invalido}</span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-slate-500 uppercase font-semibold flex items-center gap-1">
              <PhoneOff className="w-3.5 h-3.5" /> Sem Telefone
            </span>
            <span className="text-lg font-bold text-slate-800">{stats.sem_telefone}</span>
          </div>
        </div>

        <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden flex flex-col flex-1 min-h-0">
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow>
                  <TableHead>Data/Hora</TableHead>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Telefone Destino</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Detalhes</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {disparos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center p-8 text-muted-foreground">
                      Nenhum disparo encontrado para esta carteira.
                    </TableCell>
                  </TableRow>
                ) : (
                  disparos.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="text-xs">
                        {new Date(d.created_at).toLocaleString('pt-BR')}
                      </TableCell>
                      <TableCell className="font-medium text-xs">
                        {d.Contribuintes?.Nome || 'N/I'}
                      </TableCell>
                      <TableCell className="text-xs">{d.Contribuintes?.CgcCpf}</TableCell>
                      <TableCell className="text-xs font-mono">
                        {d.telefone_destino || '---'}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={
                            d.status === 'Processando'
                              ? 'bg-blue-50 text-blue-700 border-blue-200 animate-pulse'
                              : d.status === 'Entregue'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : d.status === 'Erro'
                                  ? 'bg-red-50 text-red-700 border-red-200'
                                  : d.status === 'Invalido'
                                    ? 'bg-amber-50 text-amber-700 border-amber-200'
                                    : d.status === 'Sem_Telefone'
                                      ? 'bg-slate-100 text-slate-700 border-slate-200'
                                      : ''
                          }
                        >
                          {d.status === 'Processando' ? (
                            <span className="flex items-center gap-1">
                              <Loader2 className="w-3 h-3 animate-spin" /> {d.status}
                            </span>
                          ) : (
                            d.status
                          )}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className="text-xs text-muted-foreground max-w-xs truncate"
                        title={d.mensagem_erro || ''}
                      >
                        {d.mensagem_erro || 'Sucesso'}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </div>
  )
}
