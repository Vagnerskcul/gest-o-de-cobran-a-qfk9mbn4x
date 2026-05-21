import { useEffect, useState, useCallback, useMemo } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import {
  ArrowLeft,
  Loader2,
  Send,
  Edit,
  Trash2,
  SlidersHorizontal,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetTrigger,
} from '@/components/ui/sheet'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DisparoLoteModal } from '@/components/DisparoLoteModal'
import { DebitDetailsSheet } from '@/components/DebitDetailsSheet'
import { TimelineModal } from '@/components/TimelineModal'
import { Eye, GitCommitHorizontal } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'

export default function WalletDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [carteira, setCarteira] = useState<any>(null)
  const [debitos, setDebitos] = useState<any[]>([])
  const [selectedDebitos, setSelectedDebitos] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDebitId, setSelectedDebitId] = useState<number | null>(null)

  // Filters State
  const [statusFilter, setStatusFilter] = useState<string | null>(null)
  const [walletFiltersOpen, setWalletFiltersOpen] = useState(false)
  const [filters, setFilters] = useState({
    idGuia: '',
    idGuiaExclude: false,
    inscricao: '',
    inscricaoExclude: false,
    contribuinte: '',
    contribuinteExclude: false,
    cpfCnpj: '',
    cpfCnpjExclude: false,
    valorMin: '',
    valorMax: '',
    titularAtivoUnico: false,
  })

  // Pagination State
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  // Timeline State
  const [timelineDebitoId, setTimelineDebitoId] = useState<number | null>(null)

  // Edit / Delete State
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [editData, setEditData] = useState({ nome: '', responsavel: '', status: '' })
  const [processing, setProcessing] = useState(false)

  const loadData = useCallback(async () => {
    if (!id) return
    setLoading(true)

    const { data: cartData } = await supabase.from('carteiras').select('*').eq('id', id).single()
    setCarteira(cartData)
    if (cartData) {
      setEditData({
        nome: cartData.nome,
        responsavel: cartData.responsavel || '',
        status: cartData.status,
      })
    }

    const { data: cartDebitos } = await supabase
      .from('carteira_debitos')
      .select(
        `
        debito_id,
        Debitos (
          IdGuia,
          status,
          ExercicioLancto,
          VlrTotalGuia,
          VlrOriginal,
          VlrCorrecao,
          VlrJuros,
          VlrMulta,
          VlrHonorarios,
          baixas_debitos ( valor_pago ),
          Fisicos (
            Inscricao,
            Fisico_outros (
              EhPrincipal,
              DtSaida,
              Contribuintes (
                CRC,
                Nome,
                CgcCpf
              )
            )
          )
        )
      ` as any,
      )
      .eq('carteira_id', id)

    if (cartDebitos) {
      const mapped = cartDebitos.map((item: any) => {
        const debito = item.Debitos
        const fisico = Array.isArray(debito?.Fisicos) ? debito?.Fisicos[0] : debito?.Fisicos
        const fisicoOutros = Array.isArray(fisico?.Fisico_outros)
          ? fisico?.Fisico_outros
          : fisico?.Fisico_outros
            ? [fisico?.Fisico_outros]
            : []

        const exercicio = debito?.ExercicioLancto
        const isPrincipalFlag = (val: any) =>
          val && ['S', 'SIM'].includes(String(val).toUpperCase().trim())

        let principal = fisicoOutros.find(
          (fo: any) => isPrincipalFlag(fo.EhPrincipal) && !fo.DtSaida,
        )
        if (!principal) principal = fisicoOutros.find((fo: any) => !fo.DtSaida)
        if (!principal && exercicio) {
          principal = fisicoOutros.find((fo: any) => {
            if (fo.DtSaida && isPrincipalFlag(fo.EhPrincipal)) {
              return new Date(fo.DtSaida).getFullYear() >= exercicio
            }
            return false
          })
        }
        principal = principal || fisicoOutros[0]

        const contribuinte = Array.isArray(principal?.Contribuintes)
          ? principal?.Contribuintes[0]
          : principal?.Contribuintes

        const baixas = debito?.baixas_debitos || []
        const totalPago = baixas.reduce((acc: number, b: any) => acc + (b.valor_pago || 0), 0)
        const qBaixas = baixas.length
        const rawStatus = debito?.status || 'Aberto'

        let labelStatus = 'Em aberto'
        if (rawStatus === 'Quitado') {
          labelStatus = qBaixas > 1 ? 'Quitado (pago parcelado)' : 'Quitado (À Vista)'
        } else if (rawStatus === 'Quitado Parcelado' || rawStatus === 'Quitado (pago parcelado)') {
          labelStatus = 'Quitado (pago parcelado)'
        } else if (rawStatus === 'Quitado à vista' || rawStatus === 'Quitado (À Vista)') {
          labelStatus = 'Quitado (À Vista)'
        } else if (rawStatus === 'Parcelado') {
          labelStatus = 'Parcelado (em andamento)'
        } else if (rawStatus === 'Cancelado') {
          labelStatus = 'Cancelado'
        }

        const ativos = fisicoOutros.filter((fo: any) => !fo.DtSaida)
        const apenasTitularAtivoUnico = ativos.length === 1

        return {
          debito_id: debito?.IdGuia,
          apenasTitularAtivoUnico,
          valor: debito?.VlrTotalGuia || 0,
          totalPago,
          qBaixas,
          rawStatus,
          labelStatus,
          inscricao: fisico?.Inscricao || 'N/I',
          crc: contribuinte?.CRC,
          nome: contribuinte?.Nome || 'Contribuinte Não Identificado',
          cpfCnpj: contribuinte?.CgcCpf || '---',
        }
      })
      setDebitos(mapped)
    }

    setLoading(false)
  }, [id])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    setPage(1)
  }, [filters, statusFilter])

  const filteredDebitos = useMemo(() => {
    return debitos.filter((d) => {
      if (statusFilter) {
        if (statusFilter === 'Aberto' && d.rawStatus !== 'Aberto' && d.rawStatus !== null)
          return false
        if (statusFilter === 'Cancelado' && d.rawStatus !== 'Cancelado') return false
        if (
          statusFilter === 'PagosVista' &&
          !(
            d.rawStatus === 'Quitado (À Vista)' ||
            d.rawStatus === 'Quitado à vista' ||
            (d.rawStatus === 'Quitado' && d.qBaixas <= 1)
          )
        )
          return false
        if (
          statusFilter === 'PagosParcelado' &&
          !(
            d.rawStatus === 'Quitado (pago parcelado)' ||
            d.rawStatus === 'Quitado Parcelado' ||
            d.rawStatus === 'Quitado parcelado' ||
            (d.rawStatus === 'Quitado' && d.qBaixas > 1)
          )
        )
          return false
        if (statusFilter === 'Parcelados' && d.rawStatus !== 'Parcelado') return false
      }

      if (filters.titularAtivoUnico && !d.apenasTitularAtivoUnico) return false

      if (filters.idGuia) {
        const match = String(d.debito_id) === filters.idGuia
        if (filters.idGuiaExclude ? match : !match) return false
      }
      if (filters.inscricao) {
        const match = d.inscricao.toLowerCase().includes(filters.inscricao.toLowerCase())
        if (filters.inscricaoExclude ? match : !match) return false
      }
      if (filters.contribuinte) {
        const match = d.nome.toLowerCase().includes(filters.contribuinte.toLowerCase())
        if (filters.contribuinteExclude ? match : !match) return false
      }
      if (filters.cpfCnpj) {
        const cleanTarget = String(filters.cpfCnpj).replace(/\D/g, '')
        const cleanSource = String(d.cpfCnpj).replace(/\D/g, '')
        if (cleanTarget) {
          const match = cleanSource.includes(cleanTarget)
          if (filters.cpfCnpjExclude ? match : !match) return false
        }
      }
      if (filters.valorMin) {
        if (d.valor < Number(filters.valorMin)) return false
      }
      if (filters.valorMax) {
        if (d.valor > Number(filters.valorMax)) return false
      }
      return true
    })
  }, [debitos, filters, statusFilter])

  const paginatedDebitos = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredDebitos.slice(start, start + pageSize)
  }, [filteredDebitos, page, pageSize])

  const totalPages = Math.ceil(filteredDebitos.length / pageSize)

  const selectableCount = filteredDebitos.filter(
    (d) => d.rawStatus === 'Aberto' || !d.rawStatus,
  ).length

  const handleSelectAll = () => {
    const selectable = filteredDebitos
      .filter((d) => d.rawStatus === 'Aberto' || !d.rawStatus)
      .map((d) => d.debito_id)
    setSelectedDebitos(selectable)
  }

  const handleSelectPage = () => {
    const selectableOnPage = paginatedDebitos
      .filter((d) => d.rawStatus === 'Aberto' || !d.rawStatus)
      .map((d) => d.debito_id)

    const newSet = new Set(selectedDebitos)
    selectableOnPage.forEach((id) => newSet.add(id))
    setSelectedDebitos(Array.from(newSet))
  }

  const handleUnselectAll = () => setSelectedDebitos([])

  const handleUnselectPage = () => {
    const selectableOnPage = paginatedDebitos.map((d) => d.debito_id)
    setSelectedDebitos((prev) => prev.filter((id) => !selectableOnPage.includes(id)))
  }

  const handleSelectOne = (debitoId: number, checked: boolean) => {
    if (checked) setSelectedDebitos((prev) => [...prev, debitoId])
    else setSelectedDebitos((prev) => prev.filter((x) => x !== debitoId))
  }

  const handleUpdateWallet = async () => {
    if (!editData.nome) return toast.error('Nome é obrigatório')
    setProcessing(true)
    const { error } = await supabase.from('carteiras').update(editData).eq('id', id!)
    if (error) {
      toast.error('Erro ao atualizar carteira')
    } else {
      toast.success('Carteira atualizada!')
      setEditModalOpen(false)
      loadData()
    }
    setProcessing(false)
  }

  const handleDeleteWallet = async () => {
    setProcessing(true)
    await supabase.from('carteiras').update({ status: 'Excluída' }).eq('id', id!)
    await supabase.from('carteira_debitos').delete().eq('carteira_id', id!)
    toast.success('Carteira excluída. Os débitos foram liberados para novas carteiras.')
    navigate('/wallets')
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F9FAFB]">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    )
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  const metricAberto = debitos.filter((d) => d.rawStatus === 'Aberto' || !d.rawStatus)
  const metricCancelado = debitos.filter((d) => d.rawStatus === 'Cancelado')
  const metricPagosVista = debitos.filter(
    (d) =>
      d.rawStatus === 'Quitado (À Vista)' ||
      d.rawStatus === 'Quitado à vista' ||
      (d.rawStatus === 'Quitado' && d.qBaixas <= 1),
  )
  const metricPagosParcelado = debitos.filter(
    (d) =>
      d.rawStatus === 'Quitado (pago parcelado)' ||
      d.rawStatus === 'Quitado Parcelado' ||
      d.rawStatus === 'Quitado parcelado' ||
      (d.rawStatus === 'Quitado' && d.qBaixas > 1),
  )
  const metricParcelados = debitos.filter((d) => d.rawStatus === 'Parcelado')

  const parceladosValoresPagos = metricParcelados.reduce((acc, d) => acc + d.totalPago, 0)
  const parceladosValoresAReceber = metricParcelados.reduce(
    (acc, d) => acc + Math.max(0, d.valor - d.totalPago),
    0,
  )

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full overflow-y-auto">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Link
            to="/wallets"
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Voltar para Carteiras
          </Link>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">{carteira?.nome}</h2>
            {carteira?.status === 'Excluída' && (
              <span className="px-2 py-1 bg-red-100 text-red-700 text-xs font-semibold rounded-full uppercase">
                Excluída
              </span>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Responsável: {carteira?.responsavel || 'Não atribuído'} | Status: {carteira?.status}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {carteira?.status !== 'Excluída' && (
            <>
              <Button variant="outline" className="bg-white" onClick={() => setEditModalOpen(true)}>
                <Edit className="w-4 h-4 mr-2" /> Editar
              </Button>
              <Button
                variant="outline"
                className="bg-white text-destructive border-destructive/30 hover:bg-destructive/10"
                onClick={() => setDeleteModalOpen(true)}
              >
                <Trash2 className="w-4 h-4 mr-2" /> Excluir
              </Button>
            </>
          )}
          <DisparoLoteModal
            carteiraId={id!}
            selectedIds={selectedDebitos}
            onSuccess={() => setSelectedDebitos([])}
          />
          <Link to={`/disparos?carteiraId=${id}`}>
            <Button variant="secondary" className="bg-white">
              <Send className="w-4 h-4 mr-2" /> Histórico
            </Button>
          </Link>
        </div>
      </div>

      <div className="p-6 flex-1 flex flex-col min-h-0 w-full">
        <div className="flex flex-wrap gap-4 mb-6 shrink-0">
          <Card
            className={cn(
              'flex-1 min-w-[130px] cursor-pointer transition-all h-full',
              !statusFilter ? 'ring-2 ring-primary border-primary' : 'hover:border-primary/50',
            )}
            onClick={() => setStatusFilter(null)}
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-[10px] text-muted-foreground uppercase">
                Total da Carteira
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-3xl font-bold">{debitos.length}</div>
              <p className="text-[10px] text-muted-foreground mt-1">
                {formatCurrency(debitos.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>

          <Card
            className={cn(
              'flex-1 min-w-[130px] cursor-pointer transition-all h-full',
              statusFilter === 'Aberto'
                ? 'ring-2 ring-blue-500 border-blue-500'
                : 'hover:border-blue-500/50',
            )}
            onClick={() => setStatusFilter(statusFilter === 'Aberto' ? null : 'Aberto')}
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-[10px] text-blue-600 uppercase">Em Aberto</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-3xl font-bold">{metricAberto.length}</div>
              <p className="text-[10px] text-muted-foreground mt-1">
                {formatCurrency(metricAberto.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>

          <Card
            className={cn(
              'flex-1 min-w-[130px] cursor-pointer transition-all h-full',
              statusFilter === 'PagosVista'
                ? 'ring-2 ring-emerald-500 border-emerald-500'
                : 'hover:border-emerald-500/50',
            )}
            onClick={() => setStatusFilter(statusFilter === 'PagosVista' ? null : 'PagosVista')}
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-[10px] text-emerald-600 uppercase">
                Quitados (À Vista)
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-3xl font-bold">{metricPagosVista.length}</div>
              <p className="text-[10px] text-muted-foreground mt-1">
                {formatCurrency(metricPagosVista.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>

          <Card
            className={cn(
              'flex-1 min-w-[130px] cursor-pointer transition-all h-full',
              statusFilter === 'PagosParcelado'
                ? 'ring-2 ring-teal-500 border-teal-500'
                : 'hover:border-teal-500/50',
            )}
            onClick={() =>
              setStatusFilter(statusFilter === 'PagosParcelado' ? null : 'PagosParcelado')
            }
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-[10px] text-teal-600 uppercase">
                Quitados (Parcelado)
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-3xl font-bold">{metricPagosParcelado.length}</div>
              <p className="text-[10px] text-muted-foreground mt-1">
                {formatCurrency(metricPagosParcelado.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>

          <Card
            className={cn(
              'flex-[2] min-w-[220px] cursor-pointer transition-all h-full',
              statusFilter === 'Parcelados'
                ? 'ring-2 ring-orange-500 border-orange-500'
                : 'hover:border-orange-500/50',
            )}
            onClick={() => setStatusFilter(statusFilter === 'Parcelados' ? null : 'Parcelados')}
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-[10px] text-orange-600 uppercase">Parcelados</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="flex justify-between items-end gap-2 flex-wrap">
                <div className="text-3xl font-bold">{metricParcelados.length}</div>
                <div className="flex gap-3 text-right">
                  <div className="flex flex-col">
                    <span className="text-[9px] text-muted-foreground uppercase">
                      Valores Pagos
                    </span>
                    <span className="text-xs font-semibold text-emerald-600">
                      {formatCurrency(parceladosValoresPagos)}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-[9px] text-muted-foreground uppercase">A Receber</span>
                    <span className="text-xs font-semibold text-slate-800">
                      {formatCurrency(parceladosValoresAReceber)}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card
            className={cn(
              'flex-1 min-w-[130px] cursor-pointer transition-all h-full',
              statusFilter === 'Cancelado'
                ? 'ring-2 ring-red-500 border-red-500'
                : 'hover:border-red-500/50',
            )}
            onClick={() => setStatusFilter(statusFilter === 'Cancelado' ? null : 'Cancelado')}
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-[10px] text-red-600 uppercase">Cancelados</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-3xl font-bold">{metricCancelado.length}</div>
              <p className="text-[10px] text-muted-foreground mt-1">
                {formatCurrency(metricCancelado.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center gap-2 mb-4 bg-white p-3 border border-border rounded-lg shadow-sm shrink-0">
          <div className="flex-1 text-sm font-medium text-muted-foreground">
            Listando {filteredDebitos.length} débitos
          </div>
          <Sheet open={walletFiltersOpen} onOpenChange={setWalletFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="bg-white">
                <SlidersHorizontal className="w-4 h-4 mr-2" />
                Filtros Avançados
              </Button>
            </SheetTrigger>
            <SheetContent className="w-[400px] sm:w-[540px] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Filtrar Débitos da Carteira</SheetTitle>
                <SheetDescription>Filtre os resultados exibidos na tabela abaixo.</SheetDescription>
              </SheetHeader>
              <div className="py-6 space-y-6">
                <div className="space-y-2">
                  <Label>ID Guia</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Busca Exata"
                      value={filters.idGuia}
                      onChange={(e) => setFilters({ ...filters, idGuia: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.idGuiaExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, idGuiaExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Inscrição</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Contém..."
                      value={filters.inscricao}
                      onChange={(e) => setFilters({ ...filters, inscricao: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.inscricaoExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, inscricaoExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Contribuinte</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Contém nome..."
                      value={filters.contribuinte}
                      onChange={(e) => setFilters({ ...filters, contribuinte: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.contribuinteExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, contribuinteExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>CPF/CNPJ</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Apenas números..."
                      value={filters.cpfCnpj}
                      onChange={(e) => setFilters({ ...filters, cpfCnpj: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.cpfCnpjExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, cpfCnpjExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Valor Total (Faixa)</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      type="number"
                      placeholder="Mínimo"
                      value={filters.valorMin}
                      onChange={(e) => setFilters({ ...filters, valorMin: e.target.value })}
                    />
                    <span className="text-muted-foreground">-</span>
                    <Input
                      type="number"
                      placeholder="Máximo"
                      value={filters.valorMax}
                      onChange={(e) => setFilters({ ...filters, valorMax: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t">
                  <div className="flex items-center gap-2 mb-1">
                    <Switch
                      checked={filters.titularAtivoUnico}
                      onCheckedChange={(c) => setFilters({ ...filters, titularAtivoUnico: c })}
                    />
                    <Label className="text-sm font-medium">Apenas Titular Ativo Único</Label>
                  </div>
                  <p className="text-xs text-muted-foreground ml-11">
                    Exibe apenas débitos que possuem exatamente um contribuinte ativo (sem data de
                    saída) vinculado ao imóvel.
                  </p>
                </div>
              </div>
              <SheetFooter>
                <Button
                  variant="outline"
                  onClick={() =>
                    setFilters({
                      idGuia: '',
                      idGuiaExclude: false,
                      inscricao: '',
                      inscricaoExclude: false,
                      contribuinte: '',
                      contribuinteExclude: false,
                      cpfCnpj: '',
                      cpfCnpjExclude: false,
                      valorMin: '',
                      valorMax: '',
                      titularAtivoUnico: false,
                    })
                  }
                >
                  Limpar
                </Button>
                <Button onClick={() => setWalletFiltersOpen(false)}>Concluir</Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>

        <div className="bg-white border border-border rounded-lg shadow-sm flex-1 flex flex-col min-h-0 min-h-[400px]">
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                <TableRow>
                  <TableHead className="w-16 px-4">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 px-1.5 data-[state=open]:bg-muted hover:bg-slate-200"
                        >
                          <div className="flex items-center gap-1.5">
                            <Checkbox
                              checked={
                                selectedDebitos.length === 0
                                  ? false
                                  : selectedDebitos.length >= selectableCount && selectableCount > 0
                                    ? true
                                    : 'indeterminate'
                              }
                              className="pointer-events-none"
                            />
                            <ChevronDown className="w-3 h-3 text-muted-foreground" />
                          </div>
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        <DropdownMenuItem onClick={handleSelectAll}>
                          Selecionar Todos ({selectableCount})
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleSelectPage}>
                          Selecionar Página (
                          {
                            paginatedDebitos.filter((d) => d.rawStatus === 'Aberto' || !d.rawStatus)
                              .length
                          }
                          )
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleUnselectAll}>
                          Desmarcar Todos
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleUnselectPage}>
                          Desmarcar Página
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableHead>
                  <TableHead className="w-[100px]">ID Guia</TableHead>
                  <TableHead className="w-[160px]">Status</TableHead>
                  <TableHead>Inscrição</TableHead>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right w-[120px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedDebitos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={8} className="h-32 text-center text-muted-foreground">
                      {carteira?.status === 'Excluída'
                        ? 'Os débitos desta carteira foram liberados após a exclusão.'
                        : 'Nenhum débito encontrado.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedDebitos.map((d) => {
                    const isSelectable = d.rawStatus === 'Aberto' || !d.rawStatus
                    return (
                      <TableRow
                        key={d.debito_id}
                        className={selectedDebitos.includes(d.debito_id) ? 'bg-slate-50' : ''}
                      >
                        <TableCell className="px-4">
                          <Checkbox
                            disabled={!isSelectable}
                            checked={isSelectable && selectedDebitos.includes(d.debito_id)}
                            onCheckedChange={(c) => handleSelectOne(d.debito_id, !!c)}
                          />
                        </TableCell>
                        <TableCell className="font-mono text-xs">{d.debito_id}</TableCell>
                        <TableCell>
                          <span
                            className={cn(
                              'px-2 py-1 text-[10px] font-medium rounded-full whitespace-nowrap',
                              d.rawStatus === 'Aberto' || !d.rawStatus
                                ? 'bg-blue-100 text-blue-700'
                                : d.rawStatus === 'Quitado'
                                  ? 'bg-emerald-100 text-emerald-700'
                                  : d.rawStatus === 'Quitado Parcelado'
                                    ? 'bg-teal-100 text-teal-700'
                                    : d.rawStatus === 'Parcelado'
                                      ? 'bg-orange-100 text-orange-700'
                                      : 'bg-red-100 text-red-700',
                            )}
                          >
                            {d.labelStatus}
                          </span>
                        </TableCell>
                        <TableCell className="font-mono text-xs">{d.inscricao}</TableCell>
                        <TableCell
                          className="font-medium text-sm max-w-[250px] truncate"
                          title={d.nome}
                        >
                          {d.nome}
                        </TableCell>
                        <TableCell className="text-xs">{d.cpfCnpj}</TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(d.valor)}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 bg-white"
                            onClick={() => setSelectedDebitId(d.debito_id)}
                            title="Detalhes do Débito"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 bg-white ml-2"
                            onClick={() => setTimelineDebitoId(d.debito_id)}
                            title="Régua de Cobrança"
                          >
                            <GitCommitHorizontal className="w-3.5 h-3.5 text-primary" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between px-4 py-3 bg-white border-t border-border shrink-0">
            <div className="text-sm text-muted-foreground flex items-center gap-3">
              <span>
                Mostrando {paginatedDebitos.length} de {filteredDebitos.length} registros
              </span>
              <div className="flex items-center gap-2">
                <span>Itens por página:</span>
                <Select
                  value={String(pageSize)}
                  onValueChange={(v) => {
                    setPageSize(Number(v))
                    setPage(1)
                  }}
                >
                  <SelectTrigger className="h-8 w-[70px] text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="10">10</SelectItem>
                    <SelectItem value="20">20</SelectItem>
                    <SelectItem value="50">50</SelectItem>
                    <SelectItem value="100">100</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="flex gap-1 items-center">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={page === 1}
                className="h-8"
              >
                <ChevronLeft className="w-4 h-4 mr-1" /> Anterior
              </Button>
              <div className="flex items-center px-3 text-sm text-muted-foreground font-medium">
                Página {page} de {totalPages || 1}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={page >= totalPages}
                className="h-8"
              >
                Próxima <ChevronRight className="w-4 h-4 ml-1" />
              </Button>
            </div>
          </div>
        </div>
      </div>

      <DebitDetailsSheet
        debitoId={selectedDebitId}
        carteiraId={id!}
        open={!!selectedDebitId}
        onOpenChange={(o) => !o && setSelectedDebitId(null)}
      />

      <TimelineModal
        debitoId={timelineDebitoId}
        open={!!timelineDebitoId}
        onOpenChange={(o) => !o && setTimelineDebitoId(null)}
      />

      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Carteira</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                value={editData.nome}
                onChange={(e) => setEditData({ ...editData, nome: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Responsável</Label>
              <Input
                value={editData.responsavel}
                onChange={(e) => setEditData({ ...editData, responsavel: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={editData.status}
                onValueChange={(v) => setEditData({ ...editData, status: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Ativa">Ativa</SelectItem>
                  <SelectItem value="Em Espera">Em Espera</SelectItem>
                  <SelectItem value="Pausada">Pausada</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleUpdateWallet} disabled={processing}>
              {processing ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Carteira</DialogTitle>
            <DialogDescription>
              A carteira será marcada como excluída e seus débitos retornarão para a tela de
              Consulta de Débitos para novas associações. O histórico de ações e disparos realizados
              nesta carteira será preservado.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setDeleteModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteWallet} disabled={processing}>
              {processing ? 'Excluindo...' : 'Confirmar Exclusão'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
