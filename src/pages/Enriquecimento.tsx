import { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import {
  Database,
  Loader2,
  Search,
  ChevronLeft,
  ChevronRight,
  Pencil,
  SlidersHorizontal,
  WandSparkles,
  Zap,
  ChevronsLeft,
  ChevronsRight,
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
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { ContatoEditor } from '@/components/ContatoEditor'
import { EnriquecimentoManager } from '@/components/EnriquecimentoManager'
import { EnriquecimentoFilters } from '@/components/EnriquecimentoFilters'
import {
  fetchContribuintesEnriquecimento,
  fetchAllContribuinteCrcs,
  type ContribuinteWithContatos,
  type EnriquecimentoFilterState,
} from '@/services/contribuintes'
import { toast } from 'sonner'

const PAGE_SIZES = [10, 20, 50, 100]

function getPhones(c: ContribuinteWithContatos): string {
  const fromContatos = (c.contatos || [])
    .filter((ct) => ct.tipo && (ct.tipo.includes('telefone') || ct.tipo.includes('celular')))
    .map((ct) => ct.valor)
  if (fromContatos.length > 0) return fromContatos.join(', ')
  return c.Telefones && c.Telefones.trim() !== '' ? c.Telefones : '-'
}

function getEmails(c: ContribuinteWithContatos): string {
  const fromContatos = (c.contatos || []).filter((ct) => ct.tipo === 'email').map((ct) => ct.valor)
  if (fromContatos.length > 0) return fromContatos.join(', ')
  return c.Email && c.Email.trim() !== '' ? c.Email : '-'
}

const DEFAULT_FILTERS: EnriquecimentoFilterState = {
  search: '',
  cpf: '',
  carteiraIds: [],
  contactFilter: 'todos',
}

export default function Enriquecimento() {
  const [data, setData] = useState<ContribuinteWithContatos[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [totalCount, setTotalCount] = useState(0)
  const [selectedCrcs, setSelectedCrcs] = useState<Set<number>>(new Set())
  const [allSelected, setAllSelected] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)
  const [editing, setEditing] = useState<ContribuinteWithContatos | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [carteirasOpts, setCarteirasOpts] = useState<{ id: string; nome: string }[]>([])
  const [filters, setFilters] = useState<EnriquecimentoFilterState>(DEFAULT_FILTERS)

  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((prev) => ({ ...prev, search: searchInput }))
      setPage(1)
      setSelectedCrcs(new Set())
      setAllSelected(false)
    }, 400)
    return () => clearTimeout(t)
  }, [searchInput])

  useEffect(() => {
    supabase
      .from('carteiras')
      .select('id, nome')
      .neq('status', 'Excluida')
      .order('nome', { ascending: true })
      .then(({ data }) => setCarteirasOpts(data || []))
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    const result = await fetchContribuintesEnriquecimento(filters, page, pageSize)
    setData(result.data || [])
    setTotalCount(result.count)
    setLoading(false)
  }, [filters, page, pageSize])

  useEffect(() => {
    loadData()
  }, [loadData])

  const pageCrcs = data.map((d) => d.CRC)
  const allPageSelected =
    pageCrcs.length > 0 && pageCrcs.every((crc) => selectedCrcs.has(crc) || allSelected)
  const selectedCount = allSelected ? totalCount : selectedCrcs.size
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  const toggleRow = (crc: number) => {
    setSelectedCrcs((prev) => {
      const n = new Set(prev)
      if (n.has(crc)) {
        n.delete(crc)
      } else {
        n.add(crc)
      }
      return n
    })
    setAllSelected(false)
  }

  const togglePage = () => {
    if (allPageSelected) {
      setSelectedCrcs((prev) => {
        const n = new Set(prev)
        pageCrcs.forEach((c) => n.delete(c))
        return n
      })
      setAllSelected(false)
    } else {
      setSelectedCrcs((prev) => {
        const n = new Set(prev)
        pageCrcs.forEach((c) => n.add(c))
        return n
      })
    }
  }

  const selectAll = async () => {
    setLoading(true)
    try {
      const crcs = await fetchAllContribuinteCrcs(filters)
      setSelectedCrcs(new Set(crcs))
      setAllSelected(true)
    } catch (err) {
      toast.error('Erro ao selecionar todos os registros.')
    } finally {
      setLoading(false)
    }
  }

  const deselectPage = () => {
    setSelectedCrcs((prev) => {
      const n = new Set(prev)
      pageCrcs.forEach((c) => n.delete(c))
      return n
    })
    setAllSelected(false)
  }

  const deselectAll = () => {
    setSelectedCrcs(new Set())
    setAllSelected(false)
  }

  const applyFilters = (fv: EnriquecimentoFilterState) => {
    setFilters(fv)
    setSearchInput(fv.search)
    setFiltersOpen(false)
    setPage(1)
    setSelectedCrcs(new Set())
    setAllSelected(false)
  }

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border px-4 py-3 flex flex-wrap items-center gap-3 shadow-sm shrink-0">
        <div className="flex items-center gap-2">
          <Database className="w-5 h-5 text-primary" />
          <h2 className="text-lg font-bold tracking-tight">Enriquecimento</h2>
        </div>
        <div className="relative flex-1 min-w-[180px] max-w-[280px]">
          <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Buscar por nome..."
            className="pl-8 bg-white h-9"
          />
        </div>
        <Button variant="outline" size="sm" onClick={() => setFiltersOpen(true)}>
          <SlidersHorizontal className="w-4 h-4 mr-1" /> Filtros
        </Button>
        {selectedCount > 0 && (
          <>
            <Badge variant="secondary" className="h-9 px-3 flex items-center gap-1 font-semibold">
              {selectedCount} selecionado(s)
            </Badge>
            <Button
              variant="default"
              size="sm"
              onClick={() =>
                toast.info('Funcionalidade será implementada com integração de API externa')
              }
            >
              <Zap className="w-4 h-4 mr-1" /> Enriquecer selecionados
            </Button>
          </>
        )}
        <div className="ml-auto">
          <Button variant="outline" size="sm" onClick={() => setManagerOpen(true)}>
            <WandSparkles className="w-4 h-4 mr-1" /> Gerenciar
          </Button>
        </div>
      </div>

      {selectedCount > 0 && (
        <div className="bg-primary/5 border-b border-primary/10 px-4 py-1.5 flex items-center gap-3 text-xs shrink-0">
          <button onClick={togglePage} className="text-primary hover:underline">
            {allPageSelected ? 'Desmarcar página' : 'Selecionar página'}
          </button>
          <span className="text-muted-foreground">|</span>
          {!allSelected ? (
            <button onClick={selectAll} className="text-primary hover:underline font-medium">
              Selecionar todos ({totalCount})
            </button>
          ) : (
            <button
              onClick={() => setAllSelected(false)}
              className="text-primary hover:underline font-medium"
            >
              Desmarcar seleção total
            </button>
          )}
          <span className="text-muted-foreground">|</span>
          <button onClick={deselectPage} className="text-destructive hover:underline">
            Desmarcar página
          </button>
          <button onClick={deselectAll} className="text-destructive hover:underline">
            Desmarcar todos
          </button>
        </div>
      )}

      <div className="flex-1 overflow-auto bg-white min-h-0">
        <Table>
          <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
            <TableRow className="h-9">
              <TableHead className="w-10">
                <Checkbox checked={allPageSelected} onCheckedChange={togglePage} />
              </TableHead>
              <TableHead className="h-9">Nome</TableHead>
              <TableHead className="h-9">CPF/CNPJ</TableHead>
              <TableHead className="h-9">Telefone(s)</TableHead>
              <TableHead className="h-9">Email(s)</TableHead>
              <TableHead className="h-9">Carteiras</TableHead>
              <TableHead className="w-10 h-9"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading ? (
              <TableRow key="loading">
                <TableCell colSpan={7} className="h-32 text-center">
                  <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                </TableCell>
              </TableRow>
            ) : data.length === 0 ? (
              <TableRow key="empty">
                <TableCell colSpan={7} className="text-center p-8 text-muted-foreground">
                  Nenhum contribuinte encontrado.
                </TableCell>
              </TableRow>
            ) : (
              data.map((c) => {
                const isSelected = selectedCrcs.has(c.CRC) || allSelected
                return (
                  <TableRow
                    key={c.CRC}
                    className="h-9 hover:bg-slate-50"
                    data-state={isSelected ? 'selected' : undefined}
                  >
                    <TableCell className="py-1">
                      <Checkbox checked={isSelected} onCheckedChange={() => toggleRow(c.CRC)} />
                    </TableCell>
                    <TableCell
                      className="font-medium text-xs py-1 truncate max-w-[200px]"
                      title={c.Nome || undefined}
                    >
                      {c.Nome && c.Nome.trim() !== '' ? c.Nome : 'Sem nome'}
                    </TableCell>
                    <TableCell className="text-xs py-1">
                      {c.CgcCpf && c.CgcCpf.trim() !== '' ? c.CgcCpf : 'N/I'}
                    </TableCell>
                    <TableCell className="text-xs py-1 truncate max-w-[180px]">
                      {getPhones(c)}
                    </TableCell>
                    <TableCell className="text-xs py-1 truncate max-w-[180px]">
                      {getEmails(c)}
                    </TableCell>
                    <TableCell className="py-1">
                      <div className="flex gap-1 flex-wrap">
                        {(c.carteiras || []).slice(0, 2).map((cart) => (
                          <Badge key={cart.id} variant="outline" className="text-[10px]">
                            {cart.nome}
                          </Badge>
                        ))}
                        {(c.carteiras || []).length > 2 && (
                          <span className="text-[10px] text-muted-foreground">
                            +{c.carteiras!.length - 2}
                          </span>
                        )}
                        {(!c.carteiras || c.carteiras.length === 0) && (
                          <span className="text-[10px] text-muted-foreground">-</span>
                        )}
                      </div>
                    </TableCell>
                    <TableCell className="py-1">
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-7 w-7 p-0"
                        onClick={() => setEditing(c)}
                      >
                        <Pencil className="w-3.5 h-3.5 text-slate-500" />
                      </Button>
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>

      <div className="bg-white border-t border-border px-4 py-2 flex items-center justify-between gap-4 shrink-0">
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>{totalCount} registro(s)</span>
          <Select
            value={String(pageSize)}
            onValueChange={(v) => {
              setPageSize(Number(v))
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[80px] h-8">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((s) => (
                <SelectItem key={s} value={String(s)}>
                  {s}/pág
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-8 p-0"
            disabled={page <= 1}
            onClick={() => setPage(1)}
          >
            <ChevronsLeft className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-8 p-0"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
          >
            <ChevronLeft className="w-4 h-4" />
          </Button>
          <span className="text-xs px-2">
            {page} / {totalPages}
          </span>
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-8 p-0"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
          >
            <ChevronRight className="w-4 h-4" />
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8 w-8 p-0"
            disabled={page >= totalPages}
            onClick={() => setPage(totalPages)}
          >
            <ChevronsRight className="w-4 h-4" />
          </Button>
        </div>
      </div>

      <EnriquecimentoFilters
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        onApply={applyFilters}
        currentFilters={filters}
        carteiras={carteirasOpts}
      />

      <Sheet open={managerOpen} onOpenChange={setManagerOpen}>
        <SheetContent side="right" className="w-full sm:max-w-2xl lg:max-w-3xl flex flex-col p-0">
          <SheetHeader className="p-6 pb-4 border-b">
            <SheetTitle>Gerenciar Enriquecimento</SheetTitle>
            <SheetDescription>Exportação e importação de dados enriquecidos.</SheetDescription>
          </SheetHeader>
          <div className="flex-1 p-6 overflow-auto min-h-0">
            <EnriquecimentoManager
              filters={filters}
              contribuintes={data}
              onLogAdded={loadData}
              selectedCrcs={Array.from(selectedCrcs)}
              allSelected={allSelected}
              totalCount={totalCount}
            />
          </div>
        </SheetContent>
      </Sheet>

      <ContatoEditor contribuinte={editing} onClose={() => setEditing(null)} onSaved={loadData} />
    </div>
  )
}
