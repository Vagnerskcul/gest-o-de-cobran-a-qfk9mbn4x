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
  Users,
  ShieldCheck,
  Lock,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { useAuth } from '@/hooks/use-auth'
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
  const { user, isOperador, canManageWallets } = useAuth()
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
      .select('id, nome, responsavel, status, created_at, total_cadastros, total_valor, user_id')
      .neq('status', 'Excluída')
      .order('created_at', { ascending: false })

    if (error || !carteiras) {
      setLoading(false)
      return
    }

    // Carregar relações de usuários responsáveis de carteira_usuarios
    const { data: carteiraUsuariosData } = await (supabase as any)
      .from('carteira_usuarios')
      .select('carteira_id, user_id')

    // Carregar todos os perfis para resolução de nomes
    const { data: perfisData } = await supabase.from('perfis').select('id, nome, role')

    const perfisMap = new Map<string, { nome: string; role: string }>()
    if (perfisData) {
      perfisData.forEach((p) => {
        perfisMap.set(p.id, { nome: p.nome, role: p.role })
      })
    }

    // Mapear responsáveis por carteira (Set de userIds)
    const responsaveisMap = new Map<string, Array<{ id: string; nome: string; role: string }>>()
    if (carteiraUsuariosData) {
      carteiraUsuariosData.forEach((cu: any) => {
        const perf = perfisMap.get(cu.user_id)
        const item = perf
          ? { id: cu.user_id, nome: perf.nome, role: perf.role }
          : { id: cu.user_id, nome: 'Usuário', role: 'Operador' }
        const arr = responsaveisMap.get(cu.carteira_id) || []
        if (!arr.some((x) => x.id === cu.user_id)) {
          arr.push(item)
        }
        responsaveisMap.set(cu.carteira_id, arr)
      })
    }

    // Carregar itens consolidados por carteira de carteira_itens
    const { data: itens } = await (supabase as any)
      .from('carteira_itens')
      .select('id, carteira_id, total_debito')

    // Carregar baixas registradas
    const { data: baixas } = await (supabase as any)
      .from('baixas_carteira_itens')
      .select('carteira_item_id, valor_pago')

    const baixasMap = new Map<string, number>()
    if (baixas) {
      baixas.forEach((b: any) => {
        const cur = baixasMap.get(b.carteira_item_id) || 0
        baixasMap.set(b.carteira_item_id, cur + (Number(b.valor_pago) || 0))
      })
    }

    const itensPorCarteira = new Map<string, any[]>()
    if (itens) {
      itens.forEach((it: any) => {
        const arr = itensPorCarteira.get(it.carteira_id) || []
        arr.push(it)
        itensPorCarteira.set(it.carteira_id, arr)
      })
    }

    const mapped = carteiras.map((c: any) => {
      const cItens = itensPorCarteira.get(c.id) || []
      const totalFromItens = cItens.reduce(
        (acc: number, it: any) => acc + (Number(it.total_debito) || 0),
        0,
      )
      const total = totalFromItens > 0 ? totalFromItens : Number(c.total_valor) || 0
      const qtdDebitos = cItens.length > 0 ? cItens.length : c.total_cadastros || 0

      let recoveredAmount = 0
      let recoveredCount = 0
      cItens.forEach((it: any) => {
        const paid = baixasMap.get(it.id) || 0
        if (paid > 0) {
          recoveredAmount += paid
          if (paid >= Number(it.total_debito)) {
            recoveredCount++
          }
        }
      })

      const recoveryPercentage = total > 0 ? (recoveredAmount / total) * 100 : 0
      const arrecadado = recoveredAmount
      const parcelado = 0
      const cancelado = 0
      const aReceber = Math.max(0, total - arrecadado - parcelado - cancelado)

      const responsaveisList = responsaveisMap.get(c.id) || []
      // Se não houver em carteira_usuarios, verificar criador user_id ou campo texto responsavel
      if (responsaveisList.length === 0 && c.user_id) {
        const perf = perfisMap.get(c.user_id)
        if (perf) {
          responsaveisList.push({ id: c.user_id, nome: perf.nome, role: perf.role })
        }
      }

      // Verificar se o usuário atual é responsável por esta carteira
      const isMyWallet = !!(
        user?.id &&
        (c.user_id === user.id || responsaveisList.some((r) => r.id === user.id))
      )

      return {
        ...c,
        responsaveisList,
        isMyWallet,
        qtdDebitos,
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
                              <div className="space-y-1">
                                <div className="flex items-center gap-2 flex-wrap">
                                  <CardTitle className="text-lg leading-tight group-hover:text-primary transition-colors">
                                    {carteira.nome}
                                  </CardTitle>
                                  {isOperador && carteira.isMyWallet && (
                                    <Badge className="bg-emerald-600 text-white hover:bg-emerald-700 text-[10px] font-semibold">
                                      Minha Carteira
                                    </Badge>
                                  )}
                                  {isOperador && !carteira.isMyWallet && (
                                    <Badge
                                      variant="outline"
                                      className="text-[10px] text-muted-foreground border-slate-300"
                                    >
                                      Apenas visualização
                                    </Badge>
                                  )}
                                </div>
                              </div>
                            </div>
                            <CardDescription className="space-y-1.5 mt-2">
                              <div className="flex items-center justify-between text-xs">
                                <span className="flex items-center gap-1 text-muted-foreground">
                                  <Clock className="w-3 h-3" />{' '}
                                  {format(new Date(carteira.created_at), 'dd/MM/yyyy')}
                                </span>
                              </div>
                              {/* Responsáveis em chips */}
                              <div className="flex items-start gap-1 text-xs">
                                <Users className="w-3.5 h-3.5 text-primary shrink-0 mt-0.5" />
                                <div className="flex flex-wrap gap-1">
                                  {carteira.responsaveisList.length > 0 ? (
                                    carteira.responsaveisList.map((r: any) => (
                                      <span
                                        key={r.id}
                                        className={cn(
                                          'text-[11px] px-1.5 py-0.2 rounded-full border',
                                          r.id === user?.id
                                            ? 'bg-emerald-50 text-emerald-800 border-emerald-300 font-medium'
                                            : 'bg-slate-50 text-slate-700 border-slate-200',
                                        )}
                                        title={`${r.nome} (${r.role})`}
                                      >
                                        {r.nome.split(' ')[0]}
                                      </span>
                                    ))
                                  ) : (
                                    <span className="text-muted-foreground italic text-[11px]">
                                      {carteira.responsavel || 'Não atribuído'}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="pt-4">
                            <div className="flex items-center gap-2 mb-4">
                              <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full">
                                {carteira.status}
                              </span>
                              {isOperador && !carteira.isMyWallet && (
                                <span className="text-[11px] text-amber-700 flex items-center gap-1 font-medium bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200">
                                  <Lock className="w-3 h-3" /> Acesso restrito
                                </span>
                              )}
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
                                className={cn(
                                  'w-full justify-between',
                                  isOperador && !carteira.isMyWallet
                                    ? 'text-muted-foreground border-dashed hover:bg-slate-100'
                                    : 'text-primary border-primary/20 hover:bg-primary/5 group-hover:border-primary/40',
                                )}
                              >
                                {isOperador && !carteira.isMyWallet ? (
                                  <>
                                    <span className="flex items-center gap-1">
                                      <Lock className="w-3.5 h-3.5" /> Bloqueado para Operador
                                    </span>
                                    <ChevronRight className="w-4 h-4 opacity-50" />
                                  </>
                                ) : (
                                  <>
                                    <span>Acessar Carteira</span>
                                    <ChevronRight className="w-4 h-4" />
                                  </>
                                )}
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
              {canManageWallets && (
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
              )}
            </div>
          ) : (
            <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead className="w-12"></TableHead>
                    <TableHead>Nome</TableHead>
                    <TableHead>Responsáveis</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Qtd Débitos</TableHead>
                    <TableHead className="text-right">Valor Total</TableHead>
                    <TableHead className="text-right">Permissão</TableHead>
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
                          <div className="flex items-center gap-2">
                            <span>{carteira.nome}</span>
                            {isOperador && carteira.isMyWallet && (
                              <Badge className="bg-emerald-600 text-white hover:bg-emerald-700 text-[10px] font-semibold py-0">
                                Minha
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-1 max-w-[200px]">
                            {carteira.responsaveisList.length > 0 ? (
                              carteira.responsaveisList.map((r: any) => (
                                <Badge
                                  key={r.id}
                                  variant="outline"
                                  className={cn(
                                    'text-[10px] py-0 px-1 font-normal',
                                    r.id === user?.id
                                      ? 'border-emerald-400 bg-emerald-50 text-emerald-800 font-semibold'
                                      : 'text-slate-700',
                                  )}
                                  title={`${r.nome} (${r.role})`}
                                >
                                  {r.nome.split(' ')[0]}
                                </Badge>
                              ))
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                {carteira.responsavel || 'N/I'}
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full">
                            {carteira.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">{carteira.qtdDebitos}</TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(carteira.kpi.total)}
                        </TableCell>
                        <TableCell className="text-right">
                          {isOperador && !carteira.isMyWallet ? (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-amber-700 border-amber-300 bg-amber-50"
                            >
                              <Lock className="w-2.5 h-2.5 mr-1" /> Restrito
                            </Badge>
                          ) : (
                            <Badge
                              variant="outline"
                              className="text-[10px] text-emerald-700 border-emerald-300 bg-emerald-50"
                            >
                              <ShieldCheck className="w-2.5 h-2.5 mr-1" /> Acesso total
                            </Badge>
                          )}
                        </TableCell>
                        <TableCell className="text-right text-emerald-600 font-medium">
                          {carteira.kpi.recoveryPercentage.toFixed(1)}%
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant={isOperador && !carteira.isMyWallet ? 'outline' : 'ghost'}
                            onClick={() => navigate(`/wallets/${carteira.id}`)}
                            className={cn(
                              isOperador &&
                                !carteira.isMyWallet &&
                                'text-muted-foreground opacity-70',
                            )}
                          >
                            {isOperador && !carteira.isMyWallet ? (
                              <>
                                <Lock className="w-3.5 h-3.5 mr-1" /> Bloqueado
                              </>
                            ) : (
                              <>
                                Acessar <ChevronRight className="w-4 h-4 ml-1" />
                              </>
                            )}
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
