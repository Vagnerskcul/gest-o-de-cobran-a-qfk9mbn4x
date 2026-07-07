import { useEffect, useState, useCallback } from 'react'
import { useSearchParams, Link, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import {
  ArrowLeft,
  CheckCircle2,
  XCircle,
  AlertCircle,
  PhoneOff,
  Loader2,
  Layers,
  RefreshCw,
  Eye,
  Send,
} from 'lucide-react'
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
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export default function Disparos() {
  const [searchParams] = useSearchParams()
  const navigate = useNavigate()
  const carteiraId = searchParams.get('carteiraId')
  const [disparos, setDisparos] = useState<any[]>([])
  const [acoes, setAcoes] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [isRefreshing, setIsRefreshing] = useState(false)
  const [carteirasOpts, setCarteirasOpts] = useState<any[]>([])
  const [payloadView, setPayloadView] = useState<any>(null)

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
        setLoading(false)
        setIsRefreshing(false)
        return
      }

      const acaoIds = acoesData.map((a) => a.id)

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
    const intervalId = setInterval(() => {
      load(true)
    }, 5000)

    return () => clearInterval(intervalId)
  }, [load])

  const handleRetomarLote = async (acaoId: string) => {
    try {
      toast.loading('Iniciando retomada...', { id: `resume-${acaoId}` })
      const { error } = await supabase.functions.invoke('typebot-webhook', {
        body: { retryActionId: acaoId },
      })
      if (error) throw error
      toast.success('Retomada de lote iniciada com sucesso!', { id: `resume-${acaoId}` })
      load(true)
    } catch (err: any) {
      toast.error('Erro ao retomar lote', { id: `resume-${acaoId}`, description: err.message })
    }
  }

  const stats = {
    total: disparos.length,
    processando: disparos.filter((d) => d.status === 'Processando').length,
    enviado: disparos.filter((d) => d.status === 'Enviado').length,
    entregue: disparos.filter((d) => d.status === 'Entregue').length,
    lido: disparos.filter((d) => d.status === 'Lido').length,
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

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Link
            to={carteiraId ? `/wallets/${carteiraId}` : '/wallets'}
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" />
            <span>Voltar para a Carteira</span>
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

      <div className="p-6 w-full flex-1 flex flex-col min-h-0 overflow-y-auto">
        {acoes.length > 0 && (
          <div className="mb-6 shrink-0">
            <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2">
              <Layers className="w-4 h-4 text-slate-500" /> Lotes de Disparo
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {acoes.map((acao) => {
                const acaoDisparos = disparos.filter((d) => d.acao_id === acao.id)
                const proc = acaoDisparos.filter((d) => d.status === 'Processando').length
                const total = acaoDisparos.length

                return (
                  <div
                    key={acao.id}
                    className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col"
                  >
                    <div className="flex justify-between items-start mb-2">
                      <div>
                        <span className="text-xs font-semibold text-primary">{acao.tipo_acao}</span>
                        <div className="text-xs text-muted-foreground">
                          {new Date(acao.created_at).toLocaleString('pt-BR')}
                        </div>
                      </div>
                      <Badge
                        variant="outline"
                        className={
                          acao.status === 'Concluída'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : 'bg-blue-50 text-blue-700 border-blue-200'
                        }
                      >
                        {acao.status}
                      </Badge>
                    </div>
                    <div className="flex items-center justify-between text-sm mt-auto pt-2">
                      <span className="text-slate-600 font-medium text-xs">
                        Progresso: {total - proc} / {total}
                      </span>
                      {proc > 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1 hover:bg-blue-50 hover:text-blue-700"
                          onClick={() => handleRetomarLote(acao.id)}
                        >
                          <RefreshCw className="w-3 h-3" /> Retomar ({proc})
                        </Button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-8 gap-4 mb-6 shrink-0">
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
            <span className="text-xs text-cyan-600 uppercase font-semibold flex items-center gap-1">
              <Send className="w-3.5 h-3.5" /> Enviados
            </span>
            <span className="text-lg font-bold text-slate-800">{stats.enviado}</span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-emerald-600 uppercase font-semibold flex items-center gap-1">
              <CheckCircle2 className="w-3.5 h-3.5" /> Entregues
            </span>
            <span className="text-lg font-bold text-slate-800">{stats.entregue}</span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-violet-600 uppercase font-semibold flex items-center gap-1">
              <Eye className="w-3.5 h-3.5" /> Lidos
            </span>
            <span className="text-lg font-bold text-slate-800">{stats.lido}</span>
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

        <h3 className="text-sm font-semibold text-slate-800 mb-3 flex items-center gap-2 shrink-0 mt-2">
          Histórico de Envios
        </h3>
        <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden flex flex-col flex-1 min-h-[400px]">
          <div className="flex-1 overflow-auto relative">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow>
                  <TableHead>Data/Hora</TableHead>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Telefone Destino</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Detalhes</TableHead>
                  <TableHead className="w-[100px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {disparos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center p-8 text-muted-foreground">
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
                              : d.status === 'Enviado'
                                ? 'bg-cyan-50 text-cyan-700 border-cyan-200'
                                : d.status === 'Entregue'
                                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                  : d.status === 'Lido'
                                    ? 'bg-violet-50 text-violet-700 border-violet-200'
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
                      <TableCell>
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => setPayloadView(d)}
                          title="Exibir Mensagem"
                          className="h-8 w-8 p-0"
                        >
                          <Eye className="w-4 h-4 text-primary" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      <Dialog open={!!payloadView} onOpenChange={(o) => !o && setPayloadView(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Mensagem Enviada</DialogTitle>
          </DialogHeader>
          <div className="bg-slate-50 p-4 rounded-md border border-border overflow-auto max-h-[500px]">
            <h4 className="text-sm font-semibold mb-2">Dados do Disparo</h4>
            <div className="grid grid-cols-2 gap-2 text-xs mb-4">
              <div>
                <span className="font-semibold">ID:</span> {payloadView?.id}
              </div>
              <div>
                <span className="font-semibold">Status:</span> {payloadView?.status}
              </div>
              <div>
                <span className="font-semibold">Destino:</span> {payloadView?.telefone_destino}
              </div>
              <div>
                <span className="font-semibold">Data:</span>{' '}
                {payloadView && new Date(payloadView.created_at).toLocaleString('pt-BR')}
              </div>
            </div>
            <h4 className="text-sm font-semibold mb-2 border-t pt-2 border-border">
              Payload / Conteúdo
            </h4>
            {payloadView?.payload_enviado ? (
              <pre className="text-xs font-mono whitespace-pre-wrap">
                {JSON.stringify(
                  payloadView.payload_enviado.messaging_product
                    ? {
                        messaging_product: payloadView.payload_enviado.messaging_product,
                        recipient_type: payloadView.payload_enviado.recipient_type,
                        to: payloadView.payload_enviado.to,
                        type: payloadView.payload_enviado.type,
                        template: payloadView.payload_enviado.template?.name
                          ? {
                              name: payloadView.payload_enviado.template.name,
                              language: payloadView.payload_enviado.template.language,
                              components: Array.isArray(
                                payloadView.payload_enviado.template.components,
                              )
                                ? payloadView.payload_enviado.template.components.map((c: any) => ({
                                    type: c.type,
                                    parameters: Array.isArray(c.parameters)
                                      ? c.parameters.map((p: any) => ({
                                          type: p.type,
                                          parameter_name: p.parameter_name,
                                          text: p.text,
                                          ...p,
                                        }))
                                      : c.parameters,
                                    ...c,
                                  }))
                                : payloadView.payload_enviado.template.components,
                              ...payloadView.payload_enviado.template,
                            }
                          : payloadView.payload_enviado.template,
                        ...payloadView.payload_enviado,
                      }
                    : payloadView.payload_enviado,
                  null,
                  2,
                )}
              </pre>
            ) : (
              <p className="text-xs text-muted-foreground italic">
                Nenhum payload registrado para este disparo.
              </p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
