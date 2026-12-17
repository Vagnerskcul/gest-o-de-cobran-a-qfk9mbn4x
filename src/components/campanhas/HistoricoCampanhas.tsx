import { useState, useEffect, useMemo } from 'react'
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
import { toast } from 'sonner'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
import {
  MessageSquare,
  Mail,
  CheckCircle2,
  XCircle,
  Clock,
  Eye,
  Search,
  RefreshCw,
  Loader2,
  Calendar,
  Layers,
  ShieldAlert,
  Briefcase,
  Megaphone,
} from 'lucide-react'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { fetchCampanhasList, unlockStuckCampanhas, type CampanhaRow } from '@/services/campanhas'
import { CampanhaDetailsDialog } from './CampanhaDetailsDialog'

interface HistoricoCampanhasProps {
  onCampanhaSelected?: (campanhaId: string) => void
}

export function HistoricoCampanhas({ onCampanhaSelected }: HistoricoCampanhasProps) {
  const [campanhas, setCampanhas] = useState<CampanhaRow[]>([])
  const [loading, setLoading] = useState(false)
  const [searchFilter, setSearchFilter] = useState('')
  const [tipoRemessaFilter, setTipoRemessaFilter] = useState<
    'all' | 'Campanha' | 'Cobranca_Carteira'
  >('all')
  const [canalFilter, setCanalFilter] = useState<'all' | 'WhatsApp' | 'Email'>('all')
  const [selectedCampanhaId, setSelectedCampanhaId] = useState<string | null>(null)
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [unlocking, setUnlocking] = useState(false)

  // Pagination state
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const loadCampanhas = async () => {
    setLoading(true)
    try {
      const data = await fetchCampanhasList()
      setCampanhas(data)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadCampanhas()
  }, [])

  const filteredList = useMemo(() => {
    return campanhas.filter((c) => {
      if (tipoRemessaFilter !== 'all') {
        const isCobranca = c.tipo_remessa === 'Cobranca_Carteira'
        if (tipoRemessaFilter === 'Cobranca_Carteira' && !isCobranca) return false
        if (tipoRemessaFilter === 'Campanha' && isCobranca) return false
      }
      if (canalFilter !== 'all' && c.canal !== canalFilter) return false
      if (searchFilter.trim()) {
        const term = searchFilter.toLowerCase()
        const matchNome = c.nome.toLowerCase().includes(term)
        const matchTemplate = c.template_nome?.toLowerCase().includes(term)
        const matchCarteira = c.carteiras?.nome?.toLowerCase().includes(term)
        if (!matchNome && !matchTemplate && !matchCarteira) return false
      }
      return true
    })
  }, [campanhas, searchFilter, tipoRemessaFilter, canalFilter])

  const totalPages = Math.max(1, Math.ceil(filteredList.length / pageSize))
  const paginatedList = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredList.slice(start, start + pageSize)
  }, [filteredList, page, pageSize])

  const hasStuckCampanhas = useMemo(() => {
    return campanhas.some((c) => c.status === 'Processando')
  }, [campanhas])

  const handleUnlockManual = async () => {
    setUnlocking(true)
    try {
      const res = await unlockStuckCampanhas(5)
      toast.success(
        res.campanhas_destravadas > 0
          ? `${res.campanhas_destravadas} campanha(s) e ${res.disparos_destravados} envio(s) destravados com sucesso.`
          : 'Nenhum envio travado pendente.',
      )
      loadCampanhas()
    } catch (err: any) {
      toast.error('Erro ao destravar campanhas', { description: err.message })
    } finally {
      setUnlocking(false)
    }
  }

  // Poller automático a cada 5 minutos no cliente para manter sincronizado com o cron de banco
  useEffect(() => {
    const interval = setInterval(
      () => {
        if (document.visibilityState !== 'visible') return
        unlockStuckCampanhas(15)
          .then(() => loadCampanhas())
          .catch(() => {})
      },
      5 * 60 * 1000,
    )
    return () => clearInterval(interval)
  }, [])

  const openDetails = (id: string) => {
    setSelectedCampanhaId(id)
    setDetailsOpen(true)
    if (onCampanhaSelected) onCampanhaSelected(id)
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'Concluída':
      case 'Concluido':
        return (
          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 flex items-center gap-1 border-emerald-200">
            <CheckCircle2 className="w-3 h-3 text-emerald-600" /> Concluída
          </Badge>
        )
      case 'Falha':
      case 'Erro':
        return (
          <Badge className="bg-rose-100 text-rose-800 hover:bg-rose-100 flex items-center gap-1 border-rose-200">
            <XCircle className="w-3 h-3 text-rose-600" /> Falha
          </Badge>
        )
      case 'Cancelada':
      case 'Cancelado':
        return (
          <Badge className="bg-slate-100 text-slate-800 hover:bg-slate-100 flex items-center gap-1 border-slate-200">
            <XCircle className="w-3 h-3 text-slate-600" /> Cancelada
          </Badge>
        )
      case 'Agendada':
        return (
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 flex items-center gap-1 border-amber-200">
            <Clock className="w-3 h-3 text-amber-600" /> Agendada
          </Badge>
        )
      case 'Interrompida':
        return (
          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 flex items-center gap-1 border-amber-200">
            <ShieldAlert className="w-3 h-3 text-amber-600" /> Interrompida
          </Badge>
        )
      case 'Processando':
      default:
        return (
          <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100 flex items-center gap-1 border-blue-200">
            <Clock className="w-3 h-3 text-blue-600 animate-spin" /> Em Processamento
          </Badge>
        )
    }
  }

  return (
    <div className="flex flex-col h-full bg-white">
      {/* Barra superior com busca e refresh */}
      <div className="p-4 border-b flex items-center justify-between gap-3 shrink-0 flex-wrap">
        <div className="flex items-center gap-2 flex-1 min-w-[280px]">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome, template ou carteira..."
              value={searchFilter}
              onChange={(e) => {
                setSearchFilter(e.target.value)
                setPage(1)
              }}
              className="pl-8 h-9 text-xs"
            />
          </div>

          <Select
            value={tipoRemessaFilter}
            onValueChange={(val) => {
              setTipoRemessaFilter(val as any)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-9 text-xs w-[170px] bg-white">
              <SelectValue placeholder="Tipo de Remessa" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todas as remessas</SelectItem>
              <SelectItem value="Campanha">📢 Campanhas</SelectItem>
              <SelectItem value="Cobranca_Carteira">💼 Cobrança de Carteira</SelectItem>
            </SelectContent>
          </Select>

          <Select
            value={canalFilter}
            onValueChange={(val) => {
              setCanalFilter(val as any)
              setPage(1)
            }}
          >
            <SelectTrigger className="h-9 text-xs w-[120px] bg-white">
              <SelectValue placeholder="Canal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos canais</SelectItem>
              <SelectItem value="WhatsApp">WhatsApp</SelectItem>
              <SelectItem value="Email">E-mail</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-2">
          {hasStuckCampanhas && (
            <Button
              variant="destructive"
              size="sm"
              onClick={handleUnlockManual}
              disabled={unlocking || loading}
              className="h-9 text-xs font-semibold"
              title="Destravar campanhas paradas em processamento"
            >
              <ShieldAlert className={`w-3.5 h-3.5 mr-1.5 ${unlocking ? 'animate-spin' : ''}`} />
              Destravar Envios Travados
            </Button>
          )}
          <Button
            variant="outline"
            size="sm"
            onClick={loadCampanhas}
            disabled={loading}
            className="h-9 text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 mr-1.5 ${loading ? 'animate-spin' : ''}`} />{' '}
            Atualizar Histórico
          </Button>
        </div>
      </div>

      {/* Top Grid Navigation */}
      <div className="p-3 border-b bg-slate-50/50">
        <GridPaginationSelection
          totalCount={filteredList.length}
          currentPageCount={paginatedList.length}
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          onPageChange={(p) => setPage(p)}
          onPageSizeChange={(sz) => {
            setPageSize(sz)
            setPage(1)
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemName="campanhas"
          showSelectionButtons={false}
          disabled={loading}
        />
      </div>

      {/* Tabela de Campanhas */}
      <div className="flex-1 overflow-y-auto">
        {loading ? (
          <div className="flex items-center justify-center h-48">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : filteredList.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground space-y-2">
            <Layers className="w-10 h-10 mx-auto text-slate-300" />
            <p className="text-sm font-medium">Nenhuma campanha realizada até o momento.</p>
            <p className="text-xs">Crie e dispare sua primeira campanha na aba "Novo Envio".</p>
          </div>
        ) : (
          <Table>
            <TableHeader className="bg-slate-50 sticky top-0 z-10">
              <TableRow className="h-9">
                <TableHead className="text-xs">Nome / Remessa</TableHead>
                <TableHead className="text-xs">Origem / Tipo</TableHead>
                <TableHead className="text-xs">Canal</TableHead>
                <TableHead className="text-xs">Modelo Utilizado</TableHead>
                <TableHead className="text-xs text-center">Público</TableHead>
                <TableHead className="text-xs text-center">Enviados</TableHead>
                <TableHead className="text-xs text-center">Falhas</TableHead>
                <TableHead className="text-xs">Status</TableHead>
                <TableHead className="text-xs">Data de Criação</TableHead>
                <TableHead className="text-xs text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedList.map((c) => {
                const isCobranca = c.tipo_remessa === 'Cobranca_Carteira'
                return (
                  <TableRow key={c.id} className="h-10 hover:bg-slate-50 text-xs">
                    <TableCell
                      className="font-semibold text-slate-900 max-w-[220px]"
                      title={c.nome}
                    >
                      <div className="flex flex-col truncate">
                        <span className="truncate">{c.nome}</span>
                        {isCobranca && c.carteiras?.nome && (
                          <span className="text-[10px] text-indigo-600 font-normal truncate">
                            💼 {c.carteiras.nome}
                          </span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {isCobranca ? (
                        <Badge className="bg-indigo-50 text-indigo-700 border-indigo-200 text-[10px] font-medium hover:bg-indigo-50">
                          <Briefcase className="w-2.5 h-2.5 mr-1" /> Cobrança Carteira
                        </Badge>
                      ) : (
                        <Badge
                          variant="outline"
                          className="bg-slate-50 text-slate-700 border-slate-200 text-[10px] hover:bg-slate-50"
                        >
                          <Megaphone className="w-2.5 h-2.5 mr-1 text-slate-500" /> Campanha
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1.5">
                        {c.canal === 'WhatsApp' ? (
                          <Badge
                            variant="outline"
                            className="bg-emerald-50 text-emerald-700 border-emerald-300 flex items-center gap-1"
                          >
                            <MessageSquare className="w-3 h-3 text-emerald-600" /> WhatsApp
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="bg-blue-50 text-blue-700 border-blue-300 flex items-center gap-1"
                          >
                            <Mail className="w-3 h-3 text-blue-600" /> E-mail
                          </Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell
                      className="text-muted-foreground font-mono text-[11px] max-w-[150px] truncate"
                      title={c.template_nome || '-'}
                    >
                      {c.template_nome || '-'}
                    </TableCell>
                    <TableCell className="text-center font-semibold text-slate-700">
                      {c.total_selecionados}
                    </TableCell>
                    <TableCell className="text-center font-bold text-emerald-600">
                      {c.total_enviados}
                    </TableCell>
                    <TableCell className="text-center font-bold text-rose-600">
                      {c.total_falhas + c.total_sem_contato}
                    </TableCell>
                    <TableCell>{getStatusBadge(c.status)}</TableCell>
                    <TableCell className="text-muted-foreground">
                      <div className="flex items-center gap-1 text-[11px]">
                        <Calendar className="w-3 h-3 text-slate-400" />
                        {new Date(c.created_at).toLocaleString('pt-BR', {
                          dateStyle: 'short',
                          timeStyle: 'short',
                        })}
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-7 text-xs px-2"
                        onClick={() => openDetails(c.id)}
                      >
                        <Eye className="w-3.5 h-3.5 mr-1 text-slate-600" /> Detalhes
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })}
            </TableBody>
          </Table>
        )}
      </div>

      {/* Bottom Grid Navigation */}
      <div className="p-3 border-t bg-slate-50/50">
        <GridPaginationSelection
          totalCount={filteredList.length}
          currentPageCount={paginatedList.length}
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          onPageChange={(p) => setPage(p)}
          onPageSizeChange={(sz) => {
            setPageSize(sz)
            setPage(1)
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemName="campanhas"
          showSelectionButtons={false}
          disabled={loading}
        />
      </div>

      <CampanhaDetailsDialog
        campanhaId={selectedCampanhaId}
        open={detailsOpen}
        onOpenChange={setDetailsOpen}
      />
    </div>
  )
}
