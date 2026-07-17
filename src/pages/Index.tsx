import { useState, useEffect, useCallback } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { AdvancedFiltersSheet, FiltersState } from '@/components/debitos/AdvancedFiltersSheet'
import { WalletDialog } from '@/components/debitos/WalletDialog'
import { buildGroupedQuery, makeGroupKey } from '@/services/debitos-agrupados'
import { Search, SlidersHorizontal, Layers, Loader2, ChevronDown, Receipt } from 'lucide-react'
import { toast } from 'sonner'

const emptyFilters: FiltersState = {
  inscricao: '',
  nome: '',
  cgccpf: '',
  crc: '',
  tributo: '',
  exercicio: '',
  vlrMin: '',
  vlrMax: '',
  endereco: '',
  cep: '',
  bairro: '',
  loteamento: '',
  matricula: '',
  quadra: '',
  lotes: '',
  tipoContribuinte: 'todos',
}

export default function Index() {
  const [debitos, setDebitos] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [walletDialogOpen, setWalletDialogOpen] = useState(false)
  const [selectedGroups, setSelectedGroups] = useState<string[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [totalCount, setTotalCount] = useState(0)
  const [advancedFilters, setAdvancedFilters] = useState<FiltersState>(emptyFilters)

  const loadData = useCallback(async () => {
    setLoading(true)
    const from = (page - 1) * pageSize
    const to = from + pageSize - 1
    const { data, count, error } = await buildGroupedQuery(searchTerm, advancedFilters)
      .range(from, to)
      .order('IdGuia', { ascending: false })

    if (error) {
      console.error(error)
      toast.error('Erro ao buscar débitos')
    } else {
      setDebitos(data || [])
      setTotalCount(count || 0)
    }
    setLoading(false)
  }, [searchTerm, advancedFilters, page, pageSize])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleSelectAllPage = (checked: boolean) => {
    const pageKeys = debitos.map(makeGroupKey)
    if (checked) {
      setSelectedGroups((prev) => [...new Set([...prev, ...pageKeys])])
    } else {
      setSelectedGroups((prev) => prev.filter((k) => !pageKeys.includes(k)))
    }
  }

  const handleSelectAllFiltered = async () => {
    setLoading(true)
    const { data, error } = await buildGroupedQuery(searchTerm, advancedFilters, true).limit(100000)
    if (error) {
      toast.error('Erro ao selecionar todos')
    } else {
      const allKeys = (data || []).map(makeGroupKey)
      setSelectedGroups([...new Set(allKeys)])
      toast.success(`${allKeys.length} guias selecionados`)
    }
    setLoading(false)
  }

  const handleSelectOne = (key: string, checked: boolean) => {
    if (checked) {
      setSelectedGroups((prev) => [...new Set([...prev, key])])
    } else {
      setSelectedGroups((prev) => prev.filter((k) => k !== key))
    }
  }

  const allPageKeys = debitos.map(makeGroupKey)
  const allPageSelected = debitos.length > 0 && allPageKeys.every((k) => selectedGroups.includes(k))

  return (
    <div className="p-6 max-w-7xl mx-auto h-full flex flex-col bg-[#F9FAFB]">
      <div className="flex justify-between items-center mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Receipt className="w-6 h-6 text-primary" /> Débitos a cobrar
          </h1>
          <p className="text-muted-foreground text-sm mt-1">
            Pesquise e selecione guias agrupadas para adicionar em carteiras.
          </p>
        </div>
        {selectedGroups.length > 0 && (
          <Button
            onClick={() => setWalletDialogOpen(true)}
            className="bg-primary hover:bg-primary/90"
          >
            <Layers className="w-4 h-4 mr-2" />
            Inserir em Carteira ({selectedGroups.length})
          </Button>
        )}
      </div>

      <div className="bg-white p-4 rounded-lg shadow-sm border border-border mb-4 flex gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
          <Input
            placeholder="Busca rápida por inscrição..."
            className="pl-9 bg-slate-50"
            value={searchTerm}
            onChange={(e) => {
              setSearchTerm(e.target.value)
              setPage(1)
            }}
            onKeyDown={(e) => e.key === 'Enter' && loadData()}
          />
        </div>
        <Button variant="outline" onClick={() => setFiltersOpen(true)} className="bg-white">
          <SlidersHorizontal className="w-4 h-4 mr-2" />
          Filtros Avançados
        </Button>
      </div>

      <div className="bg-white border border-border rounded-lg shadow-sm flex-1 flex flex-col min-h-0">
        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
              <TableRow>
                <TableHead className="w-16">
                  <div className="flex items-center gap-1">
                    <Checkbox
                      checked={allPageSelected}
                      onCheckedChange={(c) => handleSelectAllPage(!!c)}
                    />
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <button className="text-muted-foreground hover:text-foreground outline-none">
                          <ChevronDown className="w-4 h-4" />
                        </button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        <DropdownMenuItem onClick={() => handleSelectAllPage(true)}>
                          Selecionar página
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => handleSelectAllPage(false)}>
                          Desmarcar página
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleSelectAllFiltered}>
                          Selecionar todos ({totalCount})
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={() => setSelectedGroups([])}>
                          Desmarcar todos
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </div>
                </TableHead>
                <TableHead>Guia</TableHead>
                <TableHead>Inscrição</TableHead>
                <TableHead>Contribuinte</TableHead>
                <TableHead>Tributo</TableHead>
                <TableHead>Ano</TableHead>
                <TableHead className="text-right">Valor Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                  </TableCell>
                </TableRow>
              ) : debitos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                    Nenhuma guia disponível encontrada.
                  </TableCell>
                </TableRow>
              ) : (
                debitos.map((d) => {
                  const key = makeGroupKey(d)
                  const isSelected = selectedGroups.includes(key)
                  return (
                    <TableRow key={key} className={isSelected ? 'bg-slate-50' : ''}>
                      <TableCell>
                        <Checkbox
                          checked={isSelected}
                          onCheckedChange={(c) => handleSelectOne(key, !!c)}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-xs">{d.IdGuia}</TableCell>
                      <TableCell className="font-mono text-xs">{d.Inscricao || '-'}</TableCell>
                      <TableCell
                        className="font-medium max-w-[200px] truncate"
                        title={d.Nome || ''}
                      >
                        {d.Nome || 'N/I'}
                      </TableCell>
                      <TableCell className="text-xs">{d.tributo_descricao || '-'}</TableCell>
                      <TableCell className="text-xs">{d.ExercicioLancto || '-'}</TableCell>
                      <TableCell className="text-right font-medium text-destructive">
                        {new Intl.NumberFormat('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        }).format(d.vlr_total || 0)}
                      </TableCell>
                    </TableRow>
                  )
                })
              )}
            </TableBody>
          </Table>
        </div>
        <div className="p-4 border-t border-border flex justify-between items-center bg-slate-50 text-sm flex-wrap gap-4">
          <span className="text-muted-foreground">
            {selectedGroups.length} selecionado(s) de {totalCount} registros
          </span>
          <div className="flex items-center gap-4">
            <div className="flex items-center gap-2">
              <span className="text-muted-foreground">Itens por página:</span>
              <Select
                value={pageSize.toString()}
                onValueChange={(v) => {
                  setPageSize(Number(v))
                  setPage(1)
                }}
              >
                <SelectTrigger className="h-8 w-[70px] bg-white">
                  <SelectValue placeholder={pageSize.toString()} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="10">10</SelectItem>
                  <SelectItem value="20">20</SelectItem>
                  <SelectItem value="50">50</SelectItem>
                  <SelectItem value="100">100</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <span className="text-muted-foreground min-w-[100px] text-right">
              {totalCount === 0 ? 0 : (page - 1) * pageSize + 1} -{' '}
              {Math.min(page * pageSize, totalCount)} de {totalCount}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                className="bg-white"
                disabled={page === 1}
                onClick={() => setPage((p) => p - 1)}
              >
                Anterior
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="bg-white"
                disabled={page * pageSize >= totalCount}
                onClick={() => setPage((p) => p + 1)}
              >
                Próxima
              </Button>
            </div>
          </div>
        </div>
      </div>

      <AdvancedFiltersSheet
        open={filtersOpen}
        onOpenChange={setFiltersOpen}
        filters={advancedFilters}
        setFilters={(f) => {
          setAdvancedFilters(f)
          setPage(1)
        }}
      />
      <WalletDialog
        open={walletDialogOpen}
        onOpenChange={setWalletDialogOpen}
        selectedGroups={selectedGroups}
        onSuccess={() => {
          setSelectedGroups([])
          loadData()
        }}
      />
    </div>
  )
}
