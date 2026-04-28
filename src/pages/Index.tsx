import { useState, useEffect, useMemo, useCallback } from 'react'
import {
  Search,
  Plus,
  Filter,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { WalletDialog } from '@/components/debitos/WalletDialog'
import { AdvancedFiltersSheet, FiltersState } from '@/components/debitos/AdvancedFiltersSheet'

export default function Index() {
  const [debitos, setDebitos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedIds, setSelectedIds] = useState<number[]>([])

  // Pagination & Summaries
  const [page, setPage] = useState(0)
  const [pageSize, setPageSize] = useState(10)
  const [totalRecords, setTotalRecords] = useState(0)
  const [totalValue, setTotalValue] = useState(0)

  // Filters & Search
  const [searchType, setSearchType] = useState('nome')
  const [searchInput, setSearchInput] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [isFiltersOpen, setIsFiltersOpen] = useState(false)
  const [filters, setFilters] = useState<FiltersState>({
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
  })

  const [isWalletDialogOpen, setIsWalletDialogOpen] = useState(false)
  const { toast } = useToast()

  const buildQuery = useCallback(
    (isSum = false, allocatedIds: number[] = []) => {
      const isFisicoSearch =
        [
          'inscricao',
          'endereco',
          'cep',
          'bairro',
          'loteamento',
          'matricula',
          'quadra',
          'lotes',
        ].includes(searchType) && !!searchTerm
      const isContribuinteSearch = ['nome', 'cgccpf', 'crc'].includes(searchType) && !!searchTerm
      const isTributoSearch = searchType === 'tributo' && !!searchTerm

      const hasTributoFilter = !!filters.tributo || isTributoSearch
      const hasFisicoFilter =
        !!filters.inscricao ||
        !!filters.endereco ||
        !!filters.cep ||
        !!filters.bairro ||
        !!filters.loteamento ||
        !!filters.matricula ||
        !!filters.quadra ||
        !!filters.lotes ||
        isFisicoSearch
      const hasContribuinteFilter =
        !!filters.nome || !!filters.cgccpf || !!filters.crc || isContribuinteSearch

      const tributosJoin = hasTributoFilter ? 'Tributos!inner' : 'Tributos'
      const fisicosJoin = hasFisicoFilter || hasContribuinteFilter ? 'Fisicos!inner' : 'Fisicos'
      const fisicoOutrosJoin = hasContribuinteFilter ? 'Fisico_outros!inner' : 'Fisico_outros'
      const contribuintesJoin = hasContribuinteFilter ? 'Contribuintes!inner' : 'Contribuintes'

      const selectFields = isSum
        ? `VlrTotalGuia` +
          (hasTributoFilter ? `, ${tributosJoin}(IdTributo)` : '') +
          (hasFisicoFilter || hasContribuinteFilter
            ? `, ${fisicosJoin}(IdFisico` +
              (hasContribuinteFilter
                ? `, ${fisicoOutrosJoin}(IdFisicoOutro, ${contribuintesJoin}(CRC))`
                : '') +
              ')'
            : '')
        : `
        IdGuia, ExercicioLancto, VlrTotalGuia, IdOrigem,
        ${tributosJoin} ( * ),
        ${fisicosJoin} ( 
          *,
          ${fisicoOutrosJoin} ( 
            *,
            ${contribuintesJoin} ( * ) 
          )
        )
      `

      let query = supabase
        .from('Debitos_imoveis')
        .select(selectFields, { count: isSum ? undefined : 'exact' })

      if (filters.tributo) query = query.ilike('Tributos.Abreviacao', `%${filters.tributo}%`)
      if (filters.inscricao) query = query.ilike('Fisicos.Inscricao', `%${filters.inscricao}%`)
      if (filters.endereco) query = query.ilike('Fisicos.ImovelEndereco', `%${filters.endereco}%`)
      if (filters.cep) query = query.ilike('Fisicos.ImovelCep', `%${filters.cep}%`)
      if (filters.bairro) query = query.ilike('Fisicos.ImovelBairro', `%${filters.bairro}%`)
      if (filters.loteamento)
        query = query.ilike('Fisicos.ImovelLoteamento', `%${filters.loteamento}%`)
      if (filters.matricula) query = query.ilike('Fisicos.Matricula', `%${filters.matricula}%`)
      if (filters.quadra) query = query.ilike('Fisicos.ImovelQuadra', `%${filters.quadra}%`)
      if (filters.lotes) query = query.ilike('Fisicos.ImovelLotes', `%${filters.lotes}%`)
      if (filters.nome)
        query = query.ilike('Fisicos.Fisico_outros.Contribuintes.Nome', `%${filters.nome}%`)
      if (filters.cgccpf)
        query = query.ilike('Fisicos.Fisico_outros.Contribuintes.CgcCpf', `%${filters.cgccpf}%`)
      if (filters.crc) query = query.eq('Fisicos.Fisico_outros.Contribuintes.CRC', filters.crc)
      if (filters.exercicio) query = query.eq('ExercicioLancto', filters.exercicio)
      if (filters.vlrMin) query = query.gte('VlrTotalGuia', filters.vlrMin)
      if (filters.vlrMax) query = query.lte('VlrTotalGuia', filters.vlrMax)

      if (searchTerm) {
        if (searchType === 'nome')
          query = query.ilike('Fisicos.Fisico_outros.Contribuintes.Nome', `%${searchTerm}%`)
        if (searchType === 'cgccpf')
          query = query.ilike('Fisicos.Fisico_outros.Contribuintes.CgcCpf', `%${searchTerm}%`)
        if (searchType === 'crc')
          query = query.eq('Fisicos.Fisico_outros.Contribuintes.CRC', searchTerm)
        if (searchType === 'inscricao') query = query.ilike('Fisicos.Inscricao', `%${searchTerm}%`)
        if (searchType === 'endereco')
          query = query.ilike('Fisicos.ImovelEndereco', `%${searchTerm}%`)
        if (searchType === 'cep') query = query.ilike('Fisicos.ImovelCep', `%${searchTerm}%`)
        if (searchType === 'bairro') query = query.ilike('Fisicos.ImovelBairro', `%${searchTerm}%`)
        if (searchType === 'loteamento')
          query = query.ilike('Fisicos.ImovelLoteamento', `%${searchTerm}%`)
        if (searchType === 'matricula') query = query.ilike('Fisicos.Matricula', `%${searchTerm}%`)
        if (searchType === 'quadra') query = query.ilike('Fisicos.ImovelQuadra', `%${searchTerm}%`)
        if (searchType === 'lotes') query = query.ilike('Fisicos.ImovelLotes', `%${searchTerm}%`)
        if (searchType === 'tributo') query = query.ilike('Tributos.Abreviacao', `%${searchTerm}%`)
      }

      if (allocatedIds.length > 0) {
        query = query.not('IdGuia', 'in', `(${allocatedIds.join(',')})`)
      }

      return query
    },
    [filters, searchTerm, searchType],
  )

  const fetchDebitos = useCallback(async () => {
    setLoading(true)
    try {
      const { data: allocated } = await supabase.from('carteira_debitos').select('debito_id')
      const allocatedIds = allocated?.map((a) => a.debito_id) || []

      let query = buildQuery(false, allocatedIds)
        .order('IdGuia', { ascending: false })
        .range(page * pageSize, (page + 1) * pageSize - 1)
      const { data, count, error } = await query
      if (error) throw error

      setDebitos(data || [])
      setTotalRecords(count || 0)

      const sumQuery = buildQuery(true, allocatedIds)
      const { data: sumData, error: sumError } = await sumQuery
      if (sumError) throw sumError

      setTotalValue(
        sumData ? sumData.reduce((acc: number, curr: any) => acc + (curr.VlrTotalGuia || 0), 0) : 0,
      )
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: 'Erro ao carregar débitos: ' + err.message,
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }, [buildQuery, page, pageSize, toast])

  useEffect(() => {
    fetchDebitos()
  }, [fetchDebitos])

  const mappedDebitos = useMemo(() => {
    return debitos.map((d) => {
      const fisicos = Array.isArray(d.Fisicos) ? d.Fisicos[0] : d.Fisicos
      let principalCrc = null
      let contribuinte = null

      if (fisicos && fisicos.Fisico_outros) {
        const foArray = (
          Array.isArray(fisicos.Fisico_outros) ? fisicos.Fisico_outros : [fisicos.Fisico_outros]
        ).filter(Boolean)

        const exercicio = d.ExercicioLancto
        const isPrincipalFlag = (val: any) =>
          val && ['S', 'SIM'].includes(String(val).toUpperCase().trim())

        let prin = foArray.find((f: any) => isPrincipalFlag(f.EhPrincipal) && !f.DtSaida)
        if (!prin) prin = foArray.find((f: any) => !f.DtSaida)
        if (!prin && exercicio) {
          prin = foArray.find((f: any) => {
            if (f.DtSaida && isPrincipalFlag(f.EhPrincipal)) {
              return new Date(f.DtSaida).getFullYear() >= exercicio
            }
            return false
          })
        }
        if (!prin && exercicio) {
          prin = foArray.find((f: any) => {
            if (f.DtSaida) {
              return new Date(f.DtSaida).getFullYear() >= exercicio
            }
            return false
          })
        }
        prin = prin || foArray[0]

        if (prin) {
          principalCrc = prin.Crc ?? prin.CRC ?? null
          const conts = prin.Contribuintes || prin.contribuintes || null
          contribuinte = Array.isArray(conts) ? conts[0] : conts
        }
      }
      return {
        IdGuia: d.IdGuia,
        IdFisico: fisicos?.IdFisico || d.IdOrigem,
        Inscricao: fisicos?.Inscricao,
        Tributo: Array.isArray(d.Tributos) ? d.Tributos[0]?.Abreviacao : d.Tributos?.Abreviacao,
        Exercicio: d.ExercicioLancto,
        Valor: d.VlrTotalGuia,
        CRC: principalCrc,
        Nome: contribuinte?.Nome || 'Desconhecido',
        CgcCpf: contribuinte?.CgcCpf || 'N/I',
      }
    })
  }, [debitos])

  const handleSelectAll = (checked: boolean) => {
    const visibleIds = mappedDebitos.map((d) => d.IdGuia)
    if (checked) setSelectedIds(Array.from(new Set([...selectedIds, ...visibleIds])))
    else setSelectedIds(selectedIds.filter((id) => !visibleIds.includes(id)))
  }

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) setSelectedIds((prev) => [...prev, id])
    else setSelectedIds((prev) => prev.filter((i) => i !== id))
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shrink-0 shadow-sm z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Consulta de Débitos</h2>
          <p className="text-muted-foreground mt-1">
            Busque débitos no repositório e crie novas carteiras de cobrança.
          </p>
        </div>
        <Button
          className="bg-primary text-white"
          disabled={selectedIds.length === 0}
          onClick={() => setIsWalletDialogOpen(true)}
        >
          <Plus className="w-4 h-4 mr-2" /> Criar Carteira ({selectedIds.length})
        </Button>
      </div>

      <div className="flex-1 flex flex-col min-h-0 p-6 max-w-7xl mx-auto w-full">
        <div className="flex gap-2 mb-6">
          <div className="relative flex flex-1 items-center bg-white border border-input rounded-md shadow-sm">
            <Select value={searchType} onValueChange={setSearchType}>
              <SelectTrigger className="w-[140px] border-0 border-r rounded-r-none bg-slate-50 focus:ring-0">
                <SelectValue placeholder="Buscar por" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="nome">Nome</SelectItem>
                <SelectItem value="cgccpf">CPF/CNPJ</SelectItem>
                <SelectItem value="inscricao">Inscrição</SelectItem>
                <SelectItem value="crc">CRC</SelectItem>
                <SelectItem value="tributo">Tributo</SelectItem>
                <SelectItem value="endereco">Endereço</SelectItem>
                <SelectItem value="cep">CEP</SelectItem>
                <SelectItem value="bairro">Bairro</SelectItem>
                <SelectItem value="loteamento">Loteamento</SelectItem>
                <SelectItem value="matricula">Matrícula</SelectItem>
                <SelectItem value="quadra">Quadra</SelectItem>
                <SelectItem value="lotes">Lotes</SelectItem>
              </SelectContent>
            </Select>
            <Input
              placeholder="Digite sua busca..."
              className="border-0 rounded-l-none pl-3 focus-visible:ring-0 shadow-none"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  setSearchTerm(searchInput)
                  setPage(0)
                }
              }}
            />
          </div>
          <Button
            onClick={() => {
              setSearchTerm(searchInput)
              setPage(0)
            }}
            className="bg-primary text-white shadow-sm"
          >
            <Search className="w-4 h-4 mr-2" /> Buscar
          </Button>
          <Button
            variant="outline"
            className="bg-white shadow-sm"
            onClick={() => setIsFiltersOpen(true)}
          >
            <Filter className="w-4 h-4 mr-2" /> Filtros Avançados
          </Button>
        </div>

        <div className="flex-1 bg-white border border-border rounded-lg shadow-sm overflow-hidden flex flex-col">
          <div className="flex items-center justify-between bg-slate-50 p-4 border-b border-border">
            <div className="flex items-center gap-6">
              <div className="flex flex-col">
                <span className="text-xs text-muted-foreground uppercase font-semibold">
                  Total de Registros
                </span>
                <span className="text-xl font-bold text-foreground">{totalRecords}</span>
              </div>
              <div className="w-px h-8 bg-border" />
              <div className="flex flex-col">
                <span className="text-xs text-muted-foreground uppercase font-semibold">
                  Valor Total Filtrado
                </span>
                <span className="text-xl font-bold text-destructive">
                  {formatCurrency(totalValue)}
                </span>
              </div>
            </div>
          </div>
          <div className="overflow-auto flex-1">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={
                        mappedDebitos.length > 0 &&
                        mappedDebitos.every((d) => selectedIds.includes(d.IdGuia))
                      }
                      onCheckedChange={handleSelectAll}
                    />
                  </TableHead>
                  <TableHead>Id Físico</TableHead>
                  <TableHead>Inscrição</TableHead>
                  <TableHead>CRC</TableHead>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Tributo</TableHead>
                  <TableHead>Exercício</TableHead>
                  <TableHead className="text-right">Valor Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8">
                      Carregando...
                    </TableCell>
                  </TableRow>
                ) : mappedDebitos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8">
                      Nenhum débito encontrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  mappedDebitos.map((debito) => (
                    <TableRow key={debito.IdGuia}>
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.includes(debito.IdGuia)}
                          onCheckedChange={(c) => handleSelectOne(debito.IdGuia, !!c)}
                        />
                      </TableCell>
                      <TableCell>{debito.IdFisico || 'N/I'}</TableCell>
                      <TableCell>{debito.Inscricao || 'N/I'}</TableCell>
                      <TableCell>{debito.CRC || 'N/I'}</TableCell>
                      <TableCell className="font-medium">{debito.Nome}</TableCell>
                      <TableCell>{debito.CgcCpf}</TableCell>
                      <TableCell>{debito.Tributo || 'N/I'}</TableCell>
                      <TableCell>{debito.Exercicio}</TableCell>
                      <TableCell className="text-right font-medium text-destructive">
                        {formatCurrency(debito.Valor)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="flex items-center justify-between px-4 py-3 border-t bg-slate-50 border-border shrink-0">
            <div className="text-sm text-muted-foreground flex-1">
              {selectedIds.length} selecionados.
            </div>
            <div className="flex items-center gap-6">
              <div className="flex items-center gap-2">
                <span className="text-sm font-medium">Linhas</span>
                <Select
                  value={`${pageSize}`}
                  onValueChange={(v) => {
                    setPageSize(Number(v))
                    setPage(0)
                  }}
                >
                  <SelectTrigger className="h-8 w-[70px] bg-white">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent side="top">
                    {[10, 20, 50, 100].map((s) => (
                      <SelectItem key={s} value={`${s}`}>
                        {s}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="text-sm font-medium">
                Pág {page + 1} de {Math.max(1, Math.ceil(totalRecords / pageSize))}
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 bg-white"
                  onClick={() => setPage(0)}
                  disabled={page === 0}
                >
                  <ChevronsLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 bg-white"
                  onClick={() => setPage((p) => p - 1)}
                  disabled={page === 0}
                >
                  <ChevronLeft className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 bg-white"
                  onClick={() => setPage((p) => p + 1)}
                  disabled={page >= Math.ceil(totalRecords / pageSize) - 1}
                >
                  <ChevronRight className="h-4 w-4" />
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-8 w-8 bg-white"
                  onClick={() => setPage(Math.ceil(totalRecords / pageSize) - 1)}
                  disabled={page >= Math.ceil(totalRecords / pageSize) - 1}
                >
                  <ChevronsRight className="h-4 w-4" />
                </Button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <WalletDialog
        open={isWalletDialogOpen}
        onOpenChange={setIsWalletDialogOpen}
        selectedIds={selectedIds}
        onSuccess={() => {
          setIsWalletDialogOpen(false)
          setSelectedIds([])
          setPage(0)
        }}
      />
      <AdvancedFiltersSheet
        open={isFiltersOpen}
        onOpenChange={setIsFiltersOpen}
        filters={filters}
        setFilters={(f) => {
          setFilters(f)
          setPage(0)
        }}
      />
    </div>
  )
}
