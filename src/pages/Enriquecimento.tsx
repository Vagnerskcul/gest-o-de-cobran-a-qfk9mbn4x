import { useEffect, useState, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
import {
  Database,
  Loader2,
  Search,
  Pencil,
  SlidersHorizontal,
  WandSparkles,
  Zap,
  Sparkles,
} from 'lucide-react'
import { EnriquecerAssertivaModal } from '@/components/EnriquecerAssertivaModal'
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

function renderPhoneCell(c: ContribuinteWithContatos) {
  const assertivaPhones = (c.contatos || []).filter(
    (ct) =>
      ct.origem === 'Assertiva' &&
      ct.tipo &&
      (ct.tipo.toLowerCase().includes('telefone') || ct.tipo.toLowerCase().includes('celular')),
  )

  const otherPhones = (c.contatos || [])
    .filter(
      (ct) =>
        ct.origem !== 'Assertiva' &&
        ct.tipo &&
        (ct.tipo.toLowerCase().includes('telefone') || ct.tipo.toLowerCase().includes('celular')),
    )
    .map((ct) => ct.valor)

  const rawTelefones =
    otherPhones.length > 0
      ? otherPhones.join(', ')
      : c.Telefones && c.Telefones.trim() !== ''
        ? c.Telefones
        : null

  if (!rawTelefones && assertivaPhones.length === 0) {
    return <span className="text-muted-foreground">-</span>
  }

  return (
    <div className="flex flex-col gap-0.5 max-w-[200px]">
      {rawTelefones && <span className="truncate">{rawTelefones}</span>}
      {assertivaPhones.map((ap) => (
        <span
          key={ap.id}
          className="inline-flex items-center gap-1 text-[11px] text-indigo-700 font-mono"
        >
          <Badge
            variant="outline"
            className="text-[9px] px-1 py-0 h-4 bg-indigo-50 border-indigo-200 text-indigo-700"
          >
            Assertiva
          </Badge>
          {ap.valor}
        </span>
      ))}
    </div>
  )
}

function renderEmailCell(c: ContribuinteWithContatos) {
  const assertivaEmails = (c.contatos || []).filter(
    (ct) => ct.origem === 'Assertiva' && ct.tipo && ct.tipo.toLowerCase().includes('email'),
  )

  const otherEmails = (c.contatos || [])
    .filter((ct) => ct.origem !== 'Assertiva' && ct.tipo && ct.tipo.toLowerCase().includes('email'))
    .map((ct) => ct.valor)

  const rawEmail =
    otherEmails.length > 0
      ? otherEmails.join(', ')
      : c.Email && c.Email.trim() !== ''
        ? c.Email
        : null

  if (!rawEmail && assertivaEmails.length === 0) {
    return <span className="text-muted-foreground">-</span>
  }

  return (
    <div className="flex flex-col gap-0.5 max-w-[200px]">
      {rawEmail && <span className="truncate">{rawEmail}</span>}
      {assertivaEmails.map((ae) => (
        <span
          key={ae.id}
          className="inline-flex items-center gap-1 text-[11px] text-indigo-700 truncate"
        >
          <Badge
            variant="outline"
            className="text-[9px] px-1 py-0 h-4 bg-indigo-50 border-indigo-200 text-indigo-700"
          >
            Assertiva
          </Badge>
          <span className="truncate">{ae.valor}</span>
        </span>
      ))}
    </div>
  )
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
  const [pageSize, setPageSize] = useState(20)
  const [totalCount, setTotalCount] = useState(0)
  const [selectedCrcs, setSelectedCrcs] = useState<Set<number>>(new Set())
  const [allSelected, setAllSelected] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [managerOpen, setManagerOpen] = useState(false)
  const [editing, setEditing] = useState<ContribuinteWithContatos | null>(null)
  const [searchInput, setSearchInput] = useState('')
  const [assertivaOpen, setAssertivaOpen] = useState(false)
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

  const selectPage = () => {
    setSelectedCrcs((prev) => {
      const n = new Set(prev)
      pageCrcs.forEach((c) => n.add(c))
      return n
    })
  }

  const togglePage = () => {
    if (allPageSelected) {
      deselectPage()
    } else {
      selectPage()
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
              onClick={() => setAssertivaOpen(true)}
              className="bg-indigo-600 hover:bg-indigo-700 text-white font-semibold gap-1.5 shadow-sm"
            >
              <Sparkles className="w-4 h-4" /> Enriquecer via Assertiva ({selectedCount})
            </Button>
          </>
        )}
        <div className="ml-auto">
          <Button variant="outline" size="sm" onClick={() => setManagerOpen(true)}>
            <WandSparkles className="w-4 h-4 mr-1" /> Gerenciar
          </Button>
        </div>
      </div>

      {/* Top Grid Navigation & Selection Bar */}
      <div className="px-4 py-2 bg-white border-b shrink-0">
        <GridPaginationSelection
          selectedCount={selectedCount}
          totalCount={totalCount}
          currentPageCount={data.length}
          onSelectAll={selectAll}
          onSelectPage={selectPage}
          onDeselectAll={deselectAll}
          onDeselectPage={deselectPage}
          isPageFullySelected={allPageSelected}
          isAllSelected={allSelected}
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          onPageChange={(p) => setPage(p)}
          onPageSizeChange={(sz) => {
            setPageSize(sz)
            setPage(1)
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemName="contribuintes"
          disabled={loading}
        />
      </div>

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
                    <TableCell className="text-xs py-1">{renderPhoneCell(c)}</TableCell>
                    <TableCell className="text-xs py-1">{renderEmailCell(c)}</TableCell>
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

      <div className="px-4 py-2 bg-white border-t border-border shrink-0">
        <GridPaginationSelection
          selectedCount={selectedCount}
          totalCount={totalCount}
          currentPageCount={data.length}
          onSelectAll={selectAll}
          onSelectPage={selectPage}
          onDeselectAll={deselectAll}
          onDeselectPage={deselectPage}
          isPageFullySelected={allPageSelected}
          isAllSelected={allSelected}
          currentPage={page}
          totalPages={totalPages}
          pageSize={pageSize}
          onPageChange={(p) => setPage(p)}
          onPageSizeChange={(sz) => {
            setPageSize(sz)
            setPage(1)
          }}
          pageSizeOptions={[10, 20, 50, 100]}
          itemName="contribuintes"
          disabled={loading}
        />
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

      {/* Modal de Enriquecimento Direto via API Assertiva */}
      <EnriquecerAssertivaModal
        open={assertivaOpen}
        onOpenChange={setAssertivaOpen}
        selectedContribuintes={allSelected ? data : data.filter((c) => selectedCrcs.has(c.CRC))}
        onSuccess={() => {
          loadData()
          setSelectedCrcs(new Set())
          setAllSelected(false)
        }}
      />
    </div>
  )
}
