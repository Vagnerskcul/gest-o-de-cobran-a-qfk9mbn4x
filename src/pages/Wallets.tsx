import { useEffect, useState, useMemo } from 'react'
import {
  Filter,
  Layers,
  Clock,
  User,
  LayoutGrid,
  List,
  ChevronRight,
  Check,
  Receipt,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip'
import { supabase } from '@/lib/supabase/client'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
import { format } from 'date-fns'
import { Link, useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { toast } from 'sonner'

type ViewMode = 'grid' | 'list'

export default function Wallets() {
  const [carteiras, setCarteiras] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('list')
  const navigate = useNavigate()

  // Merge State
  const [selectedWallets, setSelectedWallets] = useState<string[]>([])
  const [mergeDialogOpen, setMergeDialogOpen] = useState(false)
  const [mergeData, setMergeData] = useState({ nome: '', responsavel: '', status: 'Ativa' })
  const [merging, setMerging] = useState(false)

  // Pagination State
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const totalPages = Math.max(1, Math.ceil(carteiras.length / pageSize))
  const paginatedCarteiras = useMemo(() => {
    const start = (page - 1) * pageSize
    return carteiras.slice(start, start + pageSize)
  }, [carteiras, page, pageSize])

  const handleSelectAll = () => {
    setSelectedWallets(carteiras.map((c) => c.id))
  }

  const handleDeselectAll = () => {
    setSelectedWallets([])
  }

  const handleSelectPage = () => {
    const pageIds = paginatedCarteiras.map((c) => c.id)
    setSelectedWallets(Array.from(new Set([...selectedWallets, ...pageIds])))
  }

  const handleDeselectPage = () => {
    const pageIds = new Set(paginatedCarteiras.map((c) => c.id))
    setSelectedWallets(selectedWallets.filter((id) => !pageIds.has(id)))
  }

  const isPageFullySelected =
    paginatedCarteiras.length > 0 && paginatedCarteiras.every((c) => selectedWallets.includes(c.id))

  useEffect(() => {
    fetchCarteiras()
  }, [])

  const fetchCarteiras = async () => {
    setLoading(true)
    const { data: carteiras, error } = await supabase
      .from('carteiras')
      .select('id, nome, responsavel, status, created_at')
      .neq('status', 'Excluída')
      .order('created_at', { ascending: false })

    if (error || !carteiras) {
      setLoading(false)
      return
    }

    let allCDs: any[] = []
    let cdPage = 0
    while (true) {
      const { data } = await supabase
        .from('carteira_debitos')
        .select('carteira_id, guia_id')
        .range(cdPage * 1000, (cdPage + 1) * 1000 - 1)
      if (!data || data.length === 0) break
      allCDs.push(...data)
      if (data.length < 1000) break
      cdPage++
    }

    const allGuiaIds = Array.from(new Set(allCDs.map((cd) => cd.guia_id).filter(Boolean)))

    const matViewData = new Map<number, any>()
    const debitosData = new Map<number, any[]>()

    const chunkSize = 500
    for (let i = 0; i < allGuiaIds.length; i += chunkSize) {
      const chunk = allGuiaIds.slice(i, i + chunkSize)

      const { data: matChunk } = await (supabase as any)
        .from('view_guias_detalhes')
        .select('IdGuia, vlr_total')
        .in('IdGuia', chunk)
      if (matChunk) {
        matChunk.forEach((m: any) => matViewData.set(m.IdGuia, m))
      }

      const { data: debChunk } = await supabase
        .from('Debitos')
        .select('IdGuia, VlrTotalGuia, VlrParcela, status, baixas_debitos(valor_pago)')
        .in('IdGuia', chunk)

      if (debChunk) {
        debChunk.forEach((d) => {
          if (!debitosData.has(d.IdGuia)) debitosData.set(d.IdGuia, [])
          debitosData.get(d.IdGuia)!.push(d)
        })
      }
    }

    const mapped = carteiras.map((c) => {
      const guias = allCDs.filter((cd) => cd.carteira_id === c.id).map((cd) => cd.guia_id)

      let total = 0
      let recoveredCount = 0
      let recoveredAmount = 0

      guias.forEach((guiaId) => {
        const debitos = debitosData.get(guiaId) || []
        const mat = matViewData.get(guiaId)

        let valGuia = mat?.vlr_total
        if (valGuia == null) {
          const maxTotalGuia = Math.max(...debitos.map((d: any) => d.VlrTotalGuia || 0), 0)
          let sumParcelas = 0
          let hasParcelasValue = false
          debitos.forEach((d: any) => {
            if (d.VlrParcela != null && d.VlrParcela > 0) {
              sumParcelas += d.VlrParcela
              hasParcelasValue = true
            }
          })
          valGuia = hasParcelasValue ? sumParcelas : maxTotalGuia || 0
        }

        total += valGuia

        let guiaPaid = 0
        let allQuitado = true
        if (debitos.length === 0) allQuitado = false

        debitos.forEach((d: any) => {
          if (d.status !== 'Quitado' && !d.status?.toLowerCase().startsWith('quitado')) {
            allQuitado = false
          }
          const paid =
            d.baixas_debitos?.reduce((acc: number, b: any) => acc + (b.valor_pago || 0), 0) || 0
          guiaPaid += paid
        })

        recoveredAmount += guiaPaid
        if (allQuitado || (valGuia > 0 && guiaPaid >= valGuia)) {
          recoveredCount++
        }
      })

      const recoveryPercentage = total > 0 ? (recoveredAmount / total) * 100 : 0
      const arrecadado = recoveredAmount
      const parcelado = 0
      const cancelado = 0
      const aReceber = Math.max(0, total - arrecadado - parcelado - cancelado)

      return {
        ...c,
        qtdDebitos: guias.length,
        kpi: {
          total,
          arrecadado,
          parcelado,
          cancelado,
          aReceber,
          recoveryPercentage,
          recoveredCount,
          recoveredAmount,
        },
      }
    })
    setCarteiras(mapped)
    setLoading(false)
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  const handleSelectWallet = (id: string, checked: boolean) => {
    if (checked) setSelectedWallets((p) => [...p, id])
    else setSelectedWallets((p) => p.filter((x) => x !== id))
  }

  const handleMerge = async () => {
    if (!mergeData.nome) return toast.error('Informe o nome da nova carteira mesclada.')
    setMerging(true)

    const { error } = await supabase.rpc('merge_carteiras', {
      wallet_ids: selectedWallets,
      new_name: mergeData.nome,
      new_responsavel: mergeData.responsavel,
      new_status: mergeData.status,
    })

    if (error) {
      toast.error('Erro ao mesclar carteiras', { description: error.message })
    } else {
      toast.success('Carteiras mescladas com sucesso!')
      setMergeDialogOpen(false)
      setSelectedWallets([])
      setMergeData({ nome: '', responsavel: '', status: 'Ativa' })
      fetchCarteiras()
    }
    setMerging(false)
  }

  return (
    <div className="p-6 max-w-7xl mx-auto w-full h-full overflow-auto bg-[#F9FAFB]">
      <div className="flex items-center justify-between mb-8 flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Layers className="w-6 h-6 text-primary" /> Gerenciamento de Carteiras
          </h1>
          <p className="text-muted-foreground mt-1">
            Monitore suas carteiras ativas, mescle grupos e configure ações de cobrança.
          </p>
        </div>
        <div className="flex items-center gap-3">
          {selectedWallets.length >= 2 && (
            <Button
              onClick={() => setMergeDialogOpen(true)}
              className="bg-primary hover:bg-primary/90 animate-fade-in"
            >
              <Receipt className="w-4 h-4 mr-2" /> Mesclar {selectedWallets.length} Carteiras
            </Button>
          )}
          <div className="flex bg-white rounded-md border p-1 shadow-sm">
            <button
              className={cn(
                'px-3 py-1.5 rounded transition-colors',
                viewMode === 'grid'
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-muted-foreground hover:bg-slate-50',
              )}
              onClick={() => setViewMode('grid')}
              title="Visualização em Cards"
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              className={cn(
                'px-3 py-1.5 rounded transition-colors',
                viewMode === 'list'
                  ? 'bg-primary/10 text-primary font-medium'
                  : 'text-muted-foreground hover:bg-slate-50',
              )}
              onClick={() => setViewMode('list')}
              title="Visualização em Lista"
            >
              <List className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando carteiras...</div>
      ) : (
        <div className="space-y-4">
          {/* Top Pagination & Selection Bar */}
          <GridPaginationSelection
            selectedCount={selectedWallets.length}
            totalCount={carteiras.length}
            currentPageCount={paginatedCarteiras.length}
            onSelectAll={handleSelectAll}
            onSelectPage={handleSelectPage}
            onDeselectAll={handleDeselectAll}
            onDeselectPage={handleDeselectPage}
            isPageFullySelected={isPageFullySelected}
            isAllSelected={carteiras.length > 0 && selectedWallets.length === carteiras.length}
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageChange={(p) => setPage(p)}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setPage(1)
            }}
            pageSizeOptions={[10, 20, 50, 100]}
            itemName="carteiras"
          />

          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              <TooltipProvider delayDuration={200}>
                {paginatedCarteiras.map((carteira) => (
                  <Tooltip key={carteira.id}>
                    <TooltipTrigger asChild>
                      <div className="h-full">
                        <Card
                          className={cn(
                            'hover:shadow-md transition-all cursor-pointer group bg-white relative h-full',
                            selectedWallets.includes(carteira.id)
                              ? 'border-primary ring-1 ring-primary/20'
                              : 'border-border/50',
                          )}
                          onClick={() => navigate(`/wallets/${carteira.id}`)}
                        >
                          <div
                            className="absolute top-4 right-4 z-10"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <Checkbox
                              checked={selectedWallets.includes(carteira.id)}
                              onCheckedChange={(c) => handleSelectWallet(carteira.id, !!c)}
                            />
                          </div>
                          <CardHeader className="pb-3 border-b border-border/40">
                            <div className="flex justify-between items-start pr-8">
                              <CardTitle className="text-lg leading-tight group-hover:text-primary transition-colors">
                                {carteira.nome}
                              </CardTitle>
                            </div>
                            <CardDescription className="flex items-center justify-between mt-1">
                              <span className="flex items-center gap-1">
                                <Clock className="w-3 h-3" />{' '}
                                {format(new Date(carteira.created_at), 'dd/MM/yyyy')}
                              </span>
                              <span className="flex items-center gap-1">
                                <User className="w-3 h-3" />{' '}
                                {carteira.responsavel || 'Não atribuído'}
                              </span>
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="pt-4">
                            <div className="flex items-center gap-2 mb-4">
                              <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full">
                                {carteira.status}
                              </span>
                            </div>
                            <div className="grid grid-cols-2 gap-3 mb-4">
                              <div className="flex flex-col">
                                <span className="text-xs text-muted-foreground uppercase font-semibold">
                                  Valor Total
                                </span>
                                <span className="font-bold text-slate-800">
                                  {formatCurrency(carteira.kpi.total)}
                                </span>
                              </div>
                              <div className="flex flex-col">
                                <span className="text-xs text-muted-foreground uppercase font-semibold">
                                  Qtd Débitos
                                </span>
                                <span className="font-semibold text-slate-700">
                                  {carteira.qtdDebitos}
                                </span>
                              </div>
                            </div>
                            <div className="mt-2">
                              <Button
                                variant="outline"
                                className="w-full text-primary border-primary/20 hover:bg-primary/5 justify-between group-hover:border-primary/40"
                              >
                                Acessar Carteira <ChevronRight className="w-4 h-4" />
                              </Button>
                            </div>
                          </CardContent>
                        </Card>
                      </div>
                    </TooltipTrigger>
                    <TooltipContent
                      side="top"
                      className="bg-slate-800 text-white border-none shadow-lg px-4 py-3"
                    >
                      <div className="space-y-2 min-w-[180px]">
                        <p className="font-semibold text-sm mb-3 border-b border-slate-700 pb-2">
                          Resumo de Recuperação
                        </p>
                        <div className="flex justify-between gap-4 text-xs">
                          <span className="text-slate-400">Recuperação:</span>
                          <span className="font-medium text-emerald-400">
                            {carteira.kpi.recoveryPercentage.toFixed(1)}%
                          </span>
                        </div>
                        <div className="flex justify-between gap-4 text-xs">
                          <span className="text-slate-400">Qtd Quitados:</span>
                          <span className="font-medium">{carteira.kpi.recoveredCount}</span>
                        </div>
                        <div className="flex justify-between gap-4 text-xs">
                          <span className="text-slate-400">Total Recuperado:</span>
                          <span className="font-medium">
                            {formatCurrency(carteira.kpi.recoveredAmount)}
                          </span>
                        </div>
                      </div>
                    </TooltipContent>
                  </Tooltip>
                ))}
              </TooltipProvider>
              <Link to="/pesquisar-debitos">
                <Card className="h-full border-dashed bg-slate-50 flex items-center justify-center text-muted-foreground hover:bg-primary/5 hover:text-primary transition-colors min-h-[250px] shadow-none cursor-pointer">
                  <div className="flex flex-col items-center gap-2 p-6 text-center">
                    <Filter className="w-8 h-8 mb-2 opacity-50" />
                    <p className="font-medium">Criar Nova Carteira</p>
                    <p className="text-xs opacity-70">
                      Pesquise débitos no sistema tributário e gere uma nova carteira.
                    </p>
                  </div>
                </Card>
              </Link>
            </div>
          ) : (
            <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="w-12"></TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Responsável</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Qtd Débitos</TableHead>
                    <TableHead className="text-right">Valor Total</TableHead>
                    <TableHead className="text-right">Recuperação</TableHead>
                    <TableHead className="w-[100px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {paginatedCarteiras.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                        Nenhuma carteira ativa encontrada.
                      </TableCell>
                    </TableRow>
                  ) : (
                    paginatedCarteiras.map((carteira) => (
                      <TableRow
                        key={carteira.id}
                        className={cn(
                          'hover:bg-slate-50/50',
                          selectedWallets.includes(carteira.id) && 'bg-slate-50',
                        )}
                      >
                        <TableCell>
                          <Checkbox
                            checked={selectedWallets.includes(carteira.id)}
                            onCheckedChange={(c) => handleSelectWallet(carteira.id, !!c)}
                          />
                        </TableCell>
                        <TableCell className="font-medium text-slate-800">
                          {carteira.nome}
                        </TableCell>
                        <TableCell>{carteira.responsavel || 'N/I'}</TableCell>
                        <TableCell>
                          <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full">
                            {carteira.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">{carteira.qtdDebitos}</TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(carteira.kpi.total)}
                        </TableCell>
                        <TableCell className="text-right text-emerald-600 font-medium">
                          {carteira.kpi.recoveryPercentage.toFixed(1)}%
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate(`/wallets/${carteira.id}`)}
                          >
                            Acessar <ChevronRight className="w-4 h-4 ml-1" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}

          {/* Bottom Pagination & Selection Bar */}
          <GridPaginationSelection
            selectedCount={selectedWallets.length}
            totalCount={carteiras.length}
            currentPageCount={paginatedCarteiras.length}
            onSelectAll={handleSelectAll}
            onSelectPage={handleSelectPage}
            onDeselectAll={handleDeselectAll}
            onDeselectPage={handleDeselectPage}
            isPageFullySelected={isPageFullySelected}
            isAllSelected={carteiras.length > 0 && selectedWallets.length === carteiras.length}
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageChange={(p) => setPage(p)}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setPage(1)
            }}
            pageSizeOptions={[10, 20, 50, 100]}
            itemName="carteiras"
          />
        </div>
      )}

      {/* Merge Dialog */}
      <Dialog open={mergeDialogOpen} onOpenChange={setMergeDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Mesclar Carteiras</DialogTitle>
            <DialogDescription>
              Você está prestes a unir {selectedWallets.length} carteiras em uma só. Os débitos e o
              histórico de ações serão consolidados na nova carteira e as carteiras antigas serão
              excluídas.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome da Nova Carteira</Label>
              <Input
                placeholder="Ex: Carteira Consolidada 2025"
                value={mergeData.nome}
                onChange={(e) => setMergeData({ ...mergeData, nome: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Responsável (Opcional)</Label>
              <Input
                placeholder="Nome do operador"
                value={mergeData.responsavel}
                onChange={(e) => setMergeData({ ...mergeData, responsavel: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Status Inicial</Label>
              <Select
                value={mergeData.status}
                onValueChange={(val) => setMergeData({ ...mergeData, status: val })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Ativa">Ativa</SelectItem>
                  <SelectItem value="Em Espera">Em Espera</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setMergeDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleMerge} disabled={merging}>
              {merging ? 'Mesclando...' : 'Confirmar União'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
