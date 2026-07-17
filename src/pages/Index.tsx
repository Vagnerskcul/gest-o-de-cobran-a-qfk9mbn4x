import { useState, useEffect } from 'react'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Filter, Wallet, Search, RefreshCw } from 'lucide-react'
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from '@/components/ui/pagination'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AdvancedFiltersSheet, FiltersState } from '@/components/debitos/AdvancedFiltersSheet'
import { WalletDialog } from '@/components/debitos/WalletDialog'
import { fetchGroupedPage, makeGroupKey, refreshMatViewDebitos } from '@/services/debitos-agrupados'
import { useToast } from '@/hooks/use-toast'
import { formatCurrency } from '@/lib/utils'

export default function Index() {
  const [searchTerm, setSearchTerm] = useState('')
  const [debts, setDebts] = useState<any[]>([])
  const [selectedDebts, setSelectedDebts] = useState<Set<string>>(new Set())
  const [isWalletDialogOpen, setIsWalletDialogOpen] = useState(false)
  const [isFiltersOpen, setIsFiltersOpen] = useState(false)
  const [currentPage, setCurrentPage] = useState(1)
  const [totalPages, setTotalPages] = useState(1)
  const [itemsPerPage, setItemsPerPage] = useState(50)
  const [totalItems, setTotalItems] = useState(0)
  const [loading, setLoading] = useState(true)

  const [filters, setFilters] = useState<FiltersState>({
    tipoContribuinte: 'todos',
    exercicioMode: 'exato',
    idFisicoMode: 'exato',
  })
  const [appliedFiltersCount, setAppliedFiltersCount] = useState(0)
  const [error, setError] = useState<string | null>(null)

  const { toast } = useToast()

  const fetchDebts = async (
    page = 1,
    limit = itemsPerPage,
    currentSearch = searchTerm,
    currentFilters = filters,
  ) => {
    setLoading(true)
    setError(null)
    try {
      const result = await fetchGroupedPage(currentSearch, currentFilters, page, limit)

      if (result.error && !result.data) {
        throw result.error
      }

      setDebts(result.data || [])
      setError(null)

      if (result.count > 0) {
        setTotalItems(result.count)
        setTotalPages(Math.ceil(result.count / limit))
      } else if (result.data && result.data.length > 0) {
        const estimatedTotal = page * limit + (result.data.length === limit ? limit : 0)
        setTotalItems(estimatedTotal)
        setTotalPages(Math.ceil(estimatedTotal / limit))
      } else {
        setTotalItems(0)
        setTotalPages(1)
      }
    } catch (err: any) {
      console.error('Error fetching debts:', err)
      const errorMessage = err?.message || 'Erro ao carregar débitos'
      if (errorMessage && errorMessage.trim() !== '') {
        setError(errorMessage)
        toast({
          title: 'Erro ao buscar débitos',
          description: errorMessage,
          variant: 'destructive',
        })
      } else {
        setError(null)
      }
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchDebts(1, itemsPerPage, searchTerm, filters)
    setCurrentPage(1)
  }, [itemsPerPage])

  useEffect(() => {
    if (currentPage > 1) {
      fetchDebts(currentPage, itemsPerPage, searchTerm, filters)
    }
  }, [currentPage])

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    fetchDebts(1, itemsPerPage, searchTerm, filters)
    setCurrentPage(1)
  }

  const handleApplyFilters = (newFilters: FiltersState) => {
    setFilters(newFilters)
    const count = Object.entries(newFilters).filter(
      ([k, v]) =>
        v !== '' &&
        v !== undefined &&
        k !== 'tipoContribuinte' &&
        k !== 'exercicioMode' &&
        k !== 'idFisicoMode',
    ).length
    setAppliedFiltersCount(count)
    fetchDebts(1, itemsPerPage, searchTerm, newFilters)
    setCurrentPage(1)
  }

  const toggleDebt = (debtId: string) => {
    const newSelected = new Set(selectedDebts)
    if (newSelected.has(debtId)) {
      newSelected.delete(debtId)
    } else {
      newSelected.add(debtId)
    }
    setSelectedDebts(newSelected)
  }

  const toggleAll = () => {
    if (selectedDebts.size === debts.length && debts.length > 0) {
      setSelectedDebts(new Set())
    } else {
      setSelectedDebts(new Set(debts.map((d) => makeGroupKey(d))))
    }
  }

  const getSelectAllState = () => {
    if (debts.length === 0) return false
    if (selectedDebts.size === 0) return false
    if (selectedDebts.size === debts.length) return true
    return 'indeterminate'
  }

  return (
    <div className="space-y-6 max-w-full">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold flex items-center gap-2">
            <Wallet className="w-6 h-6 text-primary" />
            Débitos a cobrar
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Pesquise e selecione guias agrupadas para adicionar em carteiras.
          </p>
        </div>
      </div>

      <div className="bg-card border rounded-lg overflow-hidden shadow-sm">
        <div className="p-4 border-b space-y-4">
          <form onSubmit={handleSearch} className="flex gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Busca rápida por inscrição..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-9 bg-background"
              />
            </div>
            <Button
              type="button"
              variant="outline"
              onClick={() => setIsFiltersOpen(true)}
              className="gap-2 shrink-0 relative px-4"
            >
              <Filter className="w-4 h-4" />
              <span className="hidden sm:inline">Filtros Avançados</span>
              {appliedFiltersCount > 0 && (
                <span className="absolute -top-2 -right-2 bg-primary text-primary-foreground w-5 h-5 rounded-full text-xs flex items-center justify-center font-medium shadow-sm border border-background">
                  {appliedFiltersCount}
                </span>
              )}
            </Button>
          </form>
        </div>

        {selectedDebts.size > 0 && (
          <div className="bg-primary/5 border-b px-4 py-3 flex items-center justify-between animate-fade-in">
            <span className="text-sm font-medium text-primary flex items-center gap-2">
              <div className="w-1.5 h-1.5 rounded-full bg-primary" />
              {selectedDebts.size} guia(s) selecionada(s)
            </span>
            <Button onClick={() => setIsWalletDialogOpen(true)} size="sm" className="shadow-sm">
              Adicionar à Carteira
            </Button>
          </div>
        )}

        <div className="overflow-x-auto min-h-[400px]">
          <table className="w-full text-sm text-left whitespace-nowrap">
            <thead className="text-xs text-muted-foreground uppercase bg-muted/30 border-b">
              <tr>
                <th className="px-4 py-3 w-12 font-semibold">
                  <Checkbox
                    checked={getSelectAllState()}
                    onCheckedChange={toggleAll}
                    aria-label="Selecionar tudo"
                  />
                </th>
                <th className="px-4 py-3 font-semibold">Guia</th>
                <th className="px-4 py-3 font-semibold">Inscrição</th>
                <th className="px-4 py-3 font-semibold">Contribuinte</th>
                <th className="px-4 py-3 font-semibold">Tributo</th>
                <th className="px-4 py-3 font-semibold">Ano</th>
                <th className="px-4 py-3 font-semibold text-right">Valor Total</th>
              </tr>
            </thead>
            <tbody>
              {error ? (
                <tr>
                  <td colSpan={7} className="px-4 py-24 text-center">
                    <div className="flex flex-col items-center gap-4">
                      <p className="text-destructive text-sm">
                        Erro ao carregar débitos. Tente novamente.
                      </p>
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => fetchDebts(currentPage, itemsPerPage, searchTerm, filters)}
                        className="gap-2"
                      >
                        <RefreshCw className="w-4 h-4" />
                        Tentar novamente
                      </Button>
                    </div>
                  </td>
                </tr>
              ) : loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-24 text-center text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <div className="w-6 h-6 border-2 border-primary border-t-transparent rounded-full animate-spin" />
                      <p>Carregando débitos...</p>
                    </div>
                  </td>
                </tr>
              ) : debts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-24 text-center text-muted-foreground">
                    <p>Nenhuma guia disponível encontrada.</p>
                  </td>
                </tr>
              ) : (
                debts.map((debt, index) => {
                  const id = makeGroupKey(debt)
                  return (
                    <tr
                      key={index}
                      className="border-b last:border-0 hover:bg-muted/30 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <Checkbox
                          checked={selectedDebts.has(id)}
                          onCheckedChange={() => toggleDebt(id)}
                        />
                      </td>
                      <td className="px-4 py-3 font-medium text-foreground">{debt.IdGuia}</td>
                      <td className="px-4 py-3">{debt.Inscricao || '-'}</td>
                      <td className="px-4 py-3 max-w-[200px] sm:max-w-xs truncate">
                        <div className="font-medium text-foreground truncate">
                          {debt.Nome || 'Não informado'}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">
                          {debt.CgcCpf || '-'}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center rounded-md bg-secondary/50 px-2 py-1 text-xs font-medium text-secondary-foreground ring-1 ring-inset ring-secondary/20">
                          {debt.tributo_descricao || debt.tributo_abreviacao || '-'}
                        </span>
                      </td>
                      <td className="px-4 py-3">{debt.ExercicioLancto || '-'}</td>
                      <td className="px-4 py-3 text-right font-medium text-foreground">
                        {formatCurrency(debt.vlr_total || 0)}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 border-t flex flex-col sm:flex-row items-center justify-between gap-4 text-sm text-muted-foreground bg-muted/10">
          <div className="flex items-center gap-2 font-medium">
            <span>
              {selectedDebts.size} selecionado(s) de {totalItems} registros
            </span>
          </div>

          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="hidden sm:inline">Itens por página:</span>
              <Select
                value={itemsPerPage.toString()}
                onValueChange={(v) => setItemsPerPage(Number(v))}
              >
                <SelectTrigger className="w-[70px] h-8 bg-background">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                  <SelectItem value="500">500</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <span className="hidden sm:inline whitespace-nowrap">
              {totalItems === 0 ? 0 : (currentPage - 1) * itemsPerPage + 1} -{' '}
              {Math.min(currentPage * itemsPerPage, totalItems)} de {totalItems}
            </span>

            <Pagination className="w-auto">
              <PaginationContent>
                <PaginationItem>
                  <PaginationPrevious
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      if (currentPage > 1) setCurrentPage((p) => p - 1)
                    }}
                    className={currentPage === 1 ? 'pointer-events-none opacity-50' : ''}
                  />
                </PaginationItem>
                <PaginationItem>
                  <PaginationNext
                    href="#"
                    onClick={(e) => {
                      e.preventDefault()
                      if (currentPage < totalPages) setCurrentPage((p) => p + 1)
                    }}
                    className={
                      currentPage === totalPages || totalPages === 0
                        ? 'pointer-events-none opacity-50'
                        : ''
                    }
                  />
                </PaginationItem>
              </PaginationContent>
            </Pagination>
          </div>
        </div>
      </div>

      <AdvancedFiltersSheet
        open={isFiltersOpen}
        onOpenChange={setIsFiltersOpen}
        onApplyFilters={handleApplyFilters}
        currentFilters={filters}
      />

      <WalletDialog
        open={isWalletDialogOpen}
        onOpenChange={setIsWalletDialogOpen}
        selectedGroups={Array.from(selectedDebts)}
        filters={filters}
        searchTerm={searchTerm}
        totalItems={totalItems}
        onSuccess={() => {
          setSelectedDebts(new Set())
          setLoading(true)
          refreshMatViewDebitos().finally(() => {
            fetchDebts(currentPage, itemsPerPage, searchTerm, filters)
          })
        }}
      />
    </div>
  )
}
