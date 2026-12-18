import { useState, useEffect, useMemo, useRef } from 'react'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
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
import { Input } from '@/components/ui/input'
import {
  MessageSquare,
  Mail,
  CheckCircle2,
  XCircle,
  Clock,
  AlertCircle,
  Search,
  RefreshCw,
  Loader2,
  Send,
} from 'lucide-react'
import {
  fetchCampanhaById,
  fetchDisparosByCampanha,
  type CampanhaRow,
  type DisparoCampanhaRow,
} from '@/services/campanhas'
import { LoteProgresso } from '@/components/campanhas/LoteProgresso'
import type { CampanhaLoteState } from '@/services/campanha-lotes'

interface CampanhaDetailsDialogProps {
  campanhaId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CampanhaDetailsDialog({
  campanhaId,
  open,
  onOpenChange,
}: CampanhaDetailsDialogProps) {
  const [campanha, setCampanha] = useState<CampanhaRow | null>(null)
  const [disparos, setDisparos] = useState<DisparoCampanhaRow[]>([])
  const [loading, setLoading] = useState(false)
  const [searchFilter, setSearchFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState<string>('todos')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const loadData = async () => {
    if (!campanhaId) return
    setLoading(true)
    try {
      const [camp, disps] = await Promise.all([
        fetchCampanhaById(campanhaId),
        fetchDisparosByCampanha(campanhaId),
      ])
      setCampanha(camp)
      setDisparos(disps)
    } finally {
      setLoading(false)
    }
  }

  // Quando um novo lote termina de sair, recarrega só as métricas da campanha (leitura leve).
  // A lista completa de disparos pode ter milhares de linhas: ela só é recarregada ao abrir
  // a tela ou no botão "Atualizar", para não pesar no banco a cada lote.
  const ultimoProgresso = useRef<string>('')
  const recarregarSeMudou = (state: CampanhaLoteState | null) => {
    if (!state || !campanhaId) return
    const chave = `${state.status}-${state.lotes_concluidos}`
    if (ultimoProgresso.current && ultimoProgresso.current !== chave) {
      fetchCampanhaById(campanhaId).then((camp) => {
        if (camp) setCampanha(camp)
      })
    }
    ultimoProgresso.current = chave
  }

  useEffect(() => {
    if (open && campanhaId) {
      loadData()
    }
  }, [open, campanhaId])

  const filteredDisparos = useMemo(() => {
    return disparos.filter((d) => {
      const matchesSearch =
        !searchFilter ||
        (d.contribuinte_nome &&
          d.contribuinte_nome.toLowerCase().includes(searchFilter.toLowerCase())) ||
        (d.contribuinte_cpf && d.contribuinte_cpf.includes(searchFilter)) ||
        (d.destino && d.destino.includes(searchFilter))

      const matchesStatus = statusFilter === 'todos' || d.status === statusFilter

      return matchesSearch && matchesStatus
    })
  }, [disparos, searchFilter, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filteredDisparos.length / pageSize))
  const paginatedDisparos = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredDisparos.slice(start, start + pageSize)
  }, [filteredDisparos, page, pageSize])

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Enviado':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 flex items-center gap-1 border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Enviado
          </Badge>
        )
      case 'Falha':
      case 'Erro':
        return (
          <Badge className="bg-rose-100 text-rose-800 hover:bg-rose-100 flex items-center gap-1 border-rose-200">
            <XCircle className="w-3 h-3 text-rose-600" /> Falha
          </Badge>
        )
      case 'Sem_Contato':
        return (
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 flex items-center gap-1 border-amber-200">
            <AlertCircle className="w-3 h-3 text-amber-600" /> Sem Contato
          </Badge>
        )
      case 'Invalido':
        return (
          <Badge className="bg-slate-100 text-slate-800 hover:bg-slate-100 flex items-center gap-1 border-slate-300">
            <AlertCircle className="w-3 h-3 text-slate-500" /> Contato Inválido
          </Badge>
        )
      case 'Processando':
      default:
        return (
          <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 flex items-center gap-1 border-blue-200">
            <Clock className="w-3 h-3 text-blue-600 animate-spin" /> Processando
          </Badge>
        )
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Send className="w-5 h-5 text-primary" />
              <DialogTitle className="text-lg font-bold">
                {campanha?.nome || 'Detalhes da Campanha'}
              </DialogTitle>
            </div>
            <Button variant="outline" size="sm" onClick={loadData} disabled={loading}>
              <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />{' '}
              Atualizar
            </Button>
          </div>
          <DialogDescription>
            Histórico e status detalhado dos envios individuais desta campanha.
          </DialogDescription>
        </DialogHeader>

        {/* Métricas e Resumo */}
        <div className="p-6 pb-2 border-b bg-slate-50/70 space-y-4">
          {campanhaId && <LoteProgresso campanhaId={campanhaId} onAtualizado={recarregarSeMudou} />}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            <div className="bg-white p-3 rounded-lg border shadow-xs">
              <span className="text-[11px] text-muted-foreground uppercase font-semibold">
                Total Alvo
              </span>
              <p className="text-lg font-bold text-slate-900">
                {campanha?.total_selecionados ?? 0}
              </p>
            </div>
            <div className="bg-white p-3 rounded-lg border shadow-xs">
              <span className="text-[11px] text-emerald-600 uppercase font-semibold">Enviados</span>
              <p className="text-lg font-bold text-emerald-600">{campanha?.total_enviados ?? 0}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border shadow-xs">
              <span className="text-[11px] text-rose-600 uppercase font-semibold">Falhas</span>
              <p className="text-lg font-bold text-rose-600">{campanha?.total_falhas ?? 0}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border shadow-xs">
              <span className="text-[11px] text-amber-600 uppercase font-semibold">
                Sem Contato
              </span>
              <p className="text-lg font-bold text-amber-600">{campanha?.total_sem_contato ?? 0}</p>
            </div>
            <div className="bg-white p-3 rounded-lg border shadow-xs">
              <span className="text-[11px] text-slate-600 uppercase font-semibold">
                Canal / Status
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                {campanha?.canal === 'WhatsApp' ? (
                  <MessageSquare className="w-4 h-4 text-emerald-600" />
                ) : (
                  <Mail className="w-4 h-4 text-blue-600" />
                )}
                <span className="text-xs font-bold text-slate-800">{campanha?.canal}</span>
              </div>
            </div>
          </div>

          {/* Filtros da Tabela de Disparos */}
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Filtrar por nome, CPF ou contato..."
                className="pl-8 h-8 text-xs bg-white"
                value={searchFilter}
                onChange={(e) => setSearchFilter(e.target.value)}
              />
            </div>

            <div className="flex gap-1">
              {['todos', 'Enviado', 'Falha', 'Sem_Contato', 'Invalido', 'Processando'].map((st) => (
                <Button
                  key={st}
                  variant={statusFilter === st ? 'default' : 'outline'}
                  size="sm"
                  className="h-8 text-xs"
                  onClick={() => setStatusFilter(st)}
                >
                  {st === 'todos' ? 'Todos' : st}
                </Button>
              ))}
            </div>
          </div>
        </div>

        {/* Tabela de Disparos Individuais */}
        {/* Navigation Bar */}
        <div className="p-3 border-b bg-slate-50/50">
          <GridPaginationSelection
            totalCount={filteredDisparos.length}
            currentPageCount={paginatedDisparos.length}
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageChange={(p) => setPage(p)}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setPage(1)
            }}
            pageSizeOptions={[10, 20, 50, 100]}
            itemName="destinatários"
            showSelectionButtons={false}
            disabled={loading}
          />
        </div>

        {/* Tabela de Disparos Individuais */}
        <div className="flex-1 overflow-y-auto p-0 min-h-[250px]">
          {loading ? (
            <div className="flex items-center justify-center h-48">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : filteredDisparos.length === 0 ? (
            <div className="text-center py-12 text-sm text-muted-foreground">
              Nenhum disparo encontrado para os filtros selecionados.
            </div>
          ) : (
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow className="h-8">
                  <TableHead className="text-xs h-8">Contribuinte</TableHead>
                  <TableHead className="text-xs h-8">CPF / CNPJ</TableHead>
                  <TableHead className="text-xs h-8">Destino</TableHead>
                  <TableHead className="text-xs h-8">Status</TableHead>
                  <TableHead className="text-xs h-8">Detalhes / Erro</TableHead>
                  <TableHead className="text-xs h-8 text-right">Data/Hora</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedDisparos.map((disp) => (
                  <TableRow key={disp.id} className="h-8 hover:bg-slate-50 text-xs">
                    <TableCell
                      className="py-1.5 font-medium max-w-[200px] truncate"
                      title={disp.contribuinte_nome || ''}
                    >
                      {disp.contribuinte_nome || 'Sem Nome'}
                    </TableCell>
                    <TableCell className="py-1.5 text-muted-foreground font-mono">
                      {disp.contribuinte_cpf || 'N/I'}
                    </TableCell>
                    <TableCell className="py-1.5 font-mono">
                      {disp.destino || <span className="text-muted-foreground italic">Nenhum</span>}
                    </TableCell>
                    <TableCell className="py-1.5">{getStatusBadge(disp.status)}</TableCell>
                    <TableCell
                      className="py-1.5 text-muted-foreground max-w-[220px] truncate"
                      title={disp.mensagem_erro || ''}
                    >
                      {disp.mensagem_erro ||
                        (disp.meta_message_id ? `ID: ${disp.meta_message_id}` : '-')}
                    </TableCell>
                    <TableCell className="py-1.5 text-right text-muted-foreground">
                      {new Date(disp.created_at).toLocaleTimeString('pt-BR', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </div>

        {/* Bottom Navigation */}
        <div className="p-3 border-t bg-slate-50/50">
          <GridPaginationSelection
            totalCount={filteredDisparos.length}
            currentPageCount={paginatedDisparos.length}
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageChange={(p) => setPage(p)}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setPage(1)
            }}
            pageSizeOptions={[10, 20, 50, 100]}
            itemName="destinatários"
            showSelectionButtons={false}
            disabled={loading}
          />
        </div>
      </DialogContent>
    </Dialog>
  )
}
