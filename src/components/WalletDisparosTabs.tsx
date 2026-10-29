import { useState, useMemo, useEffect, useCallback } from 'react'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { Progress } from '@/components/ui/progress'
import { ChevronDown, ChevronRight, RefreshCw, Eye, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { loadCarteiraDisparos, STATUS_STYLES } from '@/lib/disparos-utils'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

export function WalletDisparosTabs({ carteiraId }: { carteiraId: string }) {
  const [acoes, setAcoes] = useState<any[]>([])
  const [disparos, setDisparos] = useState<any[]>([])
  const [ocorrencias, setOcorrencias] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [expandedDebit, setExpandedDebit] = useState<string | null>(null)
  const [payloadView, setPayloadView] = useState<any>(null)
  const [resumingId, setResumingId] = useState<string | null>(null)

  const loadData = useCallback(async () => {
    setLoading(true)
    const result = await loadCarteiraDisparos(carteiraId)
    setAcoes(result.acoes)
    setDisparos(result.disparos)
    const { data: ocorr } = await (supabase as any)
      .from('ocorrencias_debito')
      .select('*')
      .eq('carteira_id', carteiraId)
      .order('created_at', { ascending: false })
    setOcorrencias(ocorr || [])
    setLoading(false)
  }, [carteiraId])

  useEffect(() => {
    loadData()
  }, [loadData])

  const getProgress = (acaoId: string) => {
    const ds = disparos.filter((d) => d.acao_id === acaoId)
    const total = ds.length
    const done = ds.filter((d) => d.status !== 'Processando').length
    return { total, done, pct: total > 0 ? Math.round((done / total) * 100) : 0 }
  }

  const debitoGroups = useMemo(() => {
    const groups: Record<string, any[]> = {}
    disparos.forEach((d) => {
      const idKey = d.carteira_itens?.id_origem || d.debito_id || d.carteira_item_id || 'avulso'
      if (!groups[idKey]) groups[idKey] = []
      groups[idKey].push(d)
    })
    return Object.entries(groups).map(([id, items]) => ({
      debitoId: id,
      disparos: items,
      ocorr: ocorrencias.filter((o) => items.some((i) => i.debito_id === o.debito_id)),
      contribuinte: items[0]?.Contribuintes?.Nome || 'Contribuinte',
      cpfCnpj: items[0]?.Contribuintes?.CgcCpf || '---',
    }))
  }, [disparos, ocorrencias])

  const handleResume = async (acaoId: string) => {
    setResumingId(acaoId)
    try {
      toast.loading('Retomando lote...', { id: `r-${acaoId}` })
      const { error } = await supabase.functions.invoke('typebot-webhook', {
        body: { retryActionId: acaoId },
      })
      if (error) throw error
      toast.success('Retomada iniciada!', { id: `r-${acaoId}` })
      loadData()
    } catch (e: any) {
      toast.error('Erro ao retomar', { id: `r-${acaoId}`, description: e.message })
    } finally {
      setResumingId(null)
    }
  }

  const fmt = (d: string) =>
    new Date(d).toLocaleString('pt-BR', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })

  if (loading)
    return (
      <div className="flex items-center justify-center py-10">
        <Loader2 className="w-5 h-5 animate-spin text-primary" />
      </div>
    )

  return (
    <div className="bg-white border border-border rounded-lg shadow-sm w-full">
      <Tabs defaultValue="lotes" className="w-full">
        <div className="px-4 pt-3 border-b border-border">
          <TabsList className="bg-transparent shadow-none p-0 h-auto gap-1">
            <TabsTrigger value="lotes" className="px-3 py-1.5 text-xs">
              Lotes
            </TabsTrigger>
            <TabsTrigger value="historico" className="px-3 py-1.5 text-xs">
              Histórico por débito
            </TabsTrigger>
          </TabsList>
        </div>

        <TabsContent value="lotes" className="m-0 p-0">
          <div className="overflow-auto max-h-[440px]">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow className="h-7">
                  <TableHead className="py-0.5 px-3 text-[11px]">Tipo</TableHead>
                  <TableHead className="py-0.5 px-3 text-[11px]">Data Agendada</TableHead>
                  <TableHead className="py-0.5 px-3 text-[11px]">Status</TableHead>
                  <TableHead className="py-0.5 px-3 text-[11px] w-[180px]">Progresso</TableHead>
                  <TableHead className="py-0.5 px-3 text-[11px] w-[60px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {acoes.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="text-center py-6 text-muted-foreground text-sm"
                    >
                      Nenhum lote encontrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  acoes.map((a) => {
                    const p = getProgress(a.id)
                    return (
                      <TableRow key={a.id} className="h-8 hover:bg-slate-50">
                        <TableCell className="py-0.5 px-3">
                          <Badge variant="outline" className="text-[10px] py-0 px-1.5">
                            {a.tipo_acao}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-0.5 px-3 text-[11px]">
                          {fmt(a.data_agendada || a.created_at)}
                        </TableCell>
                        <TableCell className="py-0.5 px-3">
                          <Badge
                            variant="outline"
                            className={cn(
                              'text-[10px] py-0 px-1.5',
                              a.status === 'Concluída'
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                : a.status === 'Em Andamento'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200'
                                  : 'bg-amber-50 text-amber-700 border-amber-200',
                            )}
                          >
                            {a.status}
                          </Badge>
                        </TableCell>
                        <TableCell className="py-0.5 px-3">
                          <div className="flex items-center gap-2">
                            <Progress value={p.pct} className="h-1.5 flex-1" />
                            <span className="text-[10px] text-muted-foreground whitespace-nowrap">
                              {p.done}/{p.total}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="py-0.5 px-3">
                          {p.total > p.done && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-6 w-6 p-0"
                              onClick={() => handleResume(a.id)}
                              disabled={resumingId === a.id}
                            >
                              {resumingId === a.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <RefreshCw className="w-3 h-3 text-primary" />
                              )}
                            </Button>
                          )}
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>

        <TabsContent value="historico" className="m-0 p-0">
          <div className="overflow-auto max-h-[440px]">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow className="h-7">
                  <TableHead className="py-0.5 px-3 text-[11px] w-8"></TableHead>
                  <TableHead className="py-0.5 px-3 text-[11px]">Cadastro / Guia</TableHead>
                  <TableHead className="py-0.5 px-3 text-[11px]">Contribuinte</TableHead>
                  <TableHead className="py-0.5 px-3 text-[11px]">CPF/CNPJ</TableHead>
                  <TableHead className="py-0.5 px-3 text-[11px] w-16">Disparos</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {debitoGroups.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={5}
                      className="text-center py-6 text-muted-foreground text-sm"
                    >
                      Nenhum disparo encontrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  debitoGroups.map((g) => {
                    const isExpanded = expandedDebit === g.debitoId
                    return [
                      <TableRow
                        key={g.debitoId}
                        className="h-8 cursor-pointer hover:bg-slate-50"
                        onClick={() => setExpandedDebit(isExpanded ? null : g.debitoId)}
                      >
                        <TableCell className="py-0.5 px-3">
                          {isExpanded ? (
                            <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
                          ) : (
                            <ChevronRight className="w-3.5 h-3.5 text-muted-foreground" />
                          )}
                        </TableCell>
                        <TableCell className="py-0.5 px-3 font-mono text-[11px]">
                          {g.debitoId}
                        </TableCell>
                        <TableCell
                          className="py-0.5 px-3 text-[11px] truncate max-w-[200px]"
                          title={g.contribuinte}
                        >
                          {g.contribuinte}
                        </TableCell>
                        <TableCell className="py-0.5 px-3 text-[11px]">{g.cpfCnpj}</TableCell>
                        <TableCell className="py-0.5 px-3">
                          <Badge variant="secondary" className="text-[10px] py-0 px-1.5">
                            {g.disparos.length}
                          </Badge>
                        </TableCell>
                      </TableRow>,
                      isExpanded ? (
                        <TableRow key={`${g.debitoId}-detail`} className="bg-slate-50/50">
                          <TableCell colSpan={5} className="p-2">
                            {g.disparos.length > 0 && (
                              <div className="rounded border border-border overflow-hidden mb-1">
                                <Table>
                                  <TableHeader>
                                    <TableRow className="h-6">
                                      <TableHead className="py-0 px-2 text-[10px]">
                                        Data/Hora
                                      </TableHead>
                                      <TableHead className="py-0 px-2 text-[10px]">
                                        Destino
                                      </TableHead>
                                      <TableHead className="py-0 px-2 text-[10px]">
                                        Status
                                      </TableHead>
                                      <TableHead className="py-0 px-2 text-[10px]">
                                        Detalhes
                                      </TableHead>
                                      <TableHead className="py-0 px-2 text-[10px] w-8"></TableHead>
                                    </TableRow>
                                  </TableHeader>
                                  <TableBody>
                                    {g.disparos.map((d) => (
                                      <TableRow key={d.id} className="h-6">
                                        <TableCell className="py-0 px-2 text-[10px]">
                                          {fmt(d.created_at)}
                                        </TableCell>
                                        <TableCell className="py-0 px-2 text-[10px] font-mono">
                                          {d.telefone_destino || '---'}
                                        </TableCell>
                                        <TableCell className="py-0 px-2">
                                          <Badge
                                            variant="outline"
                                            className={cn(
                                              'text-[9px] py-0 px-1',
                                              STATUS_STYLES[d.status]?.color || '',
                                            )}
                                          >
                                            {d.status}
                                          </Badge>
                                        </TableCell>
                                        <TableCell
                                          className="py-0 px-2 text-[10px] text-muted-foreground max-w-[140px] truncate"
                                          title={d.mensagem_erro || ''}
                                        >
                                          {d.mensagem_erro || 'Sucesso'}
                                        </TableCell>
                                        <TableCell className="py-0 px-2">
                                          <Button
                                            variant="ghost"
                                            size="sm"
                                            className="h-5 w-5 p-0"
                                            onClick={() => setPayloadView(d)}
                                          >
                                            <Eye className="w-2.5 h-2.5 text-primary" />
                                          </Button>
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </div>
                            )}
                            {g.ocorr.length > 0 && (
                              <div className="rounded border border-border overflow-hidden">
                                <div className="px-2 py-1 bg-slate-100 text-[10px] font-semibold text-muted-foreground">
                                  Ocorrências
                                </div>
                                <Table>
                                  <TableBody>
                                    {g.ocorr.map((o) => (
                                      <TableRow key={o.id} className="h-6">
                                        <TableCell className="py-0 px-2 text-[10px] w-[120px]">
                                          {fmt(o.created_at)}
                                        </TableCell>
                                        <TableCell className="py-0 px-2">
                                          <Badge
                                            variant="outline"
                                            className="text-[9px] py-0 px-1 bg-violet-50 text-violet-700 border-violet-200"
                                          >
                                            {o.etapa}
                                          </Badge>
                                        </TableCell>
                                        <TableCell className="py-0 px-2 text-[10px] text-muted-foreground">
                                          {o.descricao}
                                        </TableCell>
                                      </TableRow>
                                    ))}
                                  </TableBody>
                                </Table>
                              </div>
                            )}
                          </TableCell>
                        </TableRow>
                      ) : null,
                    ]
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </TabsContent>
      </Tabs>

      <Dialog open={!!payloadView} onOpenChange={(o) => !o && setPayloadView(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Conteúdo da Mensagem</DialogTitle>
          </DialogHeader>
          <div className="bg-slate-50 p-4 rounded-md border border-border overflow-auto max-h-[400px]">
            {payloadView?.payload_enviado ? (
              <pre className="text-xs font-mono whitespace-pre-wrap">
                {JSON.stringify(payloadView.payload_enviado, null, 2)}
              </pre>
            ) : (
              <p className="text-xs text-muted-foreground italic">Nenhum payload registrado.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
