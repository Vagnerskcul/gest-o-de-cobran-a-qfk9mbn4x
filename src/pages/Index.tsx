import { useState, useEffect, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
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
import { AdvancedFiltersSheet, FiltersState } from '@/components/debitos/AdvancedFiltersSheet'
import { WalletDialog } from '@/components/debitos/WalletDialog'
import { Search, SlidersHorizontal, Layers, Loader2 } from 'lucide-react'
import { toast } from 'sonner'

export default function Index() {
  const [debitos, setDebitos] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [walletDialogOpen, setWalletDialogOpen] = useState(false)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [searchTerm, setSearchTerm] = useState('')
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)

  const [advancedFilters, setAdvancedFilters] = useState<FiltersState>({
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
  })

  const loadData = useCallback(async () => {
    setLoading(true)

    // Fetch IDs of debits that are already in active wallets
    const { data: activeWalletDebits } = await supabase
      .from('carteira_debitos')
      .select('debito_id, carteiras!inner(status)')
      .neq('carteiras.status', 'Excluída')

    const excludedIds = activeWalletDebits?.map((d) => d.debito_id) || []

    let query = supabase.from('Debitos_imoveis').select(
      `
        IdGuia, ExercicioLancto, VlrTotalGuia,
        Fisicos!inner (
          Inscricao, ImovelEndereco, ImovelBairro, ImovelCep,
          Fisico_outros!inner (
            EhPrincipal, DtSaida,
            Contribuintes!inner (
              CRC, Nome, CgcCpf
            )
          )
        ),
        Tributos!inner(Descricao)
      `,
      { count: 'exact' },
    )

    // Hide debits already in an active wallet
    if (excludedIds.length > 0) {
      // Chunking if array is too large, but for standard usage this works fine
      query = query.not('IdGuia', 'in', `(${excludedIds.join(',')})`)
    }

    if (searchTerm) {
      query = query.ilike('Fisicos.Inscricao', `%${searchTerm}%`)
    }

    if (advancedFilters.inscricao)
      query = query.ilike('Fisicos.Inscricao', `%${advancedFilters.inscricao}%`)
    if (advancedFilters.endereco)
      query = query.ilike('Fisicos.ImovelEndereco', `%${advancedFilters.endereco}%`)
    if (advancedFilters.bairro)
      query = query.ilike('Fisicos.ImovelBairro', `%${advancedFilters.bairro}%`)
    if (advancedFilters.cep) query = query.ilike('Fisicos.ImovelCep', `%${advancedFilters.cep}%`)

    if (advancedFilters.nome)
      query = query.ilike('Fisicos.Fisico_outros.Contribuintes.Nome', `%${advancedFilters.nome}%`)
    if (advancedFilters.cgccpf)
      query = query.ilike(
        'Fisicos.Fisico_outros.Contribuintes.CgcCpf',
        `%${advancedFilters.cgccpf}%`,
      )
    if (advancedFilters.crc)
      query = query.eq('Fisicos.Fisico_outros.Contribuintes.CRC', advancedFilters.crc)

    if (advancedFilters.tributo)
      query = query.ilike('Tributos.Descricao', `%${advancedFilters.tributo}%`)
    if (advancedFilters.exercicio) query = query.eq('ExercicioLancto', advancedFilters.exercicio)
    if (advancedFilters.vlrMin) query = query.gte('VlrTotalGuia', advancedFilters.vlrMin)
    if (advancedFilters.vlrMax) query = query.lte('VlrTotalGuia', advancedFilters.vlrMax)

    if (advancedFilters.tipoContribuinte === 'principal') {
      query = query.in('Fisicos.Fisico_outros.EhPrincipal', ['S', 'SIM', 'Sim', 'sim'])
    } else {
      query = query.is('Fisicos.Fisico_outros.DtSaida', null)
    }

    const pageSize = 50
    const from = (page - 1) * pageSize
    const to = from + pageSize - 1

    query = query.range(from, to).order('IdGuia', { ascending: false })

    const { data, count, error } = await query

    if (error) {
      console.error(error)
      toast.error('Erro ao buscar débitos')
    } else {
      const mapped = (data || []).map((item) => {
        const fisico = Array.isArray(item.Fisicos) ? item.Fisicos[0] : item.Fisicos
        const fo = Array.isArray(fisico?.Fisico_outros)
          ? fisico?.Fisico_outros[0]
          : fisico?.Fisico_outros
        const cont = Array.isArray(fo?.Contribuintes) ? fo?.Contribuintes[0] : fo?.Contribuintes
        const trib = Array.isArray(item.Tributos) ? item.Tributos[0] : item.Tributos

        return {
          id: item.IdGuia,
          inscricao: fisico?.Inscricao || '',
          contribuinte: cont?.Nome || 'N/I',
          cpfCnpj: cont?.CgcCpf || '',
          tributo: trib?.Descricao || '',
          exercicio: item.ExercicioLancto,
          valor: item.VlrTotalGuia || 0,
        }
      })
      setDebitos(mapped)
      setTotalCount(count || 0)
    }
    setLoading(false)
  }, [searchTerm, advancedFilters, page])

  useEffect(() => {
    loadData()
  }, [loadData])

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(debitos.map((d) => d.id))
    } else {
      setSelectedIds([])
    }
  }

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => [...prev, id])
    } else {
      setSelectedIds((prev) => prev.filter((x) => x !== id))
    }
  }

  return (
    <div className="p-6 max-w-7xl mx-auto h-full flex flex-col bg-[#F9FAFB]">
      <div className="flex justify-between items-center mb-6 flex-wrap gap-4">
        <div>
          <h1 className="text-2xl font-bold text-foreground">Consulta de Débitos</h1>
          <p className="text-muted-foreground text-sm mt-1">
            Pesquise e selecione débitos disponíveis para adicionar em carteiras.
          </p>
        </div>
        <div className="flex gap-2">
          {selectedIds.length > 0 && (
            <Button
              onClick={() => setWalletDialogOpen(true)}
              className="bg-primary hover:bg-primary/90"
            >
              <Layers className="w-4 h-4 mr-2" />
              Inserir em Carteira ({selectedIds.length})
            </Button>
          )}
        </div>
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
                <TableHead className="w-12">
                  <Checkbox
                    checked={selectedIds.length > 0 && selectedIds.length === debitos.length}
                    onCheckedChange={(c) => handleSelectAll(!!c)}
                  />
                </TableHead>
                <TableHead>Guia</TableHead>
                <TableHead>Inscrição</TableHead>
                <TableHead>Contribuinte</TableHead>
                <TableHead>Tributo/Ano</TableHead>
                <TableHead className="text-right">Valor Total</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center">
                    <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                  </TableCell>
                </TableRow>
              ) : debitos.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                    Nenhum débito disponível encontrado. (Débitos em carteiras ativas não são
                    listados)
                  </TableCell>
                </TableRow>
              ) : (
                debitos.map((d) => (
                  <TableRow key={d.id} className={selectedIds.includes(d.id) ? 'bg-slate-50' : ''}>
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(d.id)}
                        onCheckedChange={(c) => handleSelectOne(d.id, !!c)}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs">{d.id}</TableCell>
                    <TableCell className="font-mono text-xs">{d.inscricao}</TableCell>
                    <TableCell
                      className="font-medium max-w-[200px] truncate"
                      title={d.contribuinte}
                    >
                      {d.contribuinte}
                    </TableCell>
                    <TableCell className="text-xs">
                      {d.tributo} {d.exercicio ? `- ${d.exercicio}` : ''}
                    </TableCell>
                    <TableCell className="text-right font-medium text-destructive">
                      {new Intl.NumberFormat('pt-BR', {
                        style: 'currency',
                        currency: 'BRL',
                      }).format(d.valor)}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
        <div className="p-4 border-t border-border flex justify-between items-center bg-slate-50 text-sm">
          <span className="text-muted-foreground">Total: {totalCount} registros</span>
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
              disabled={debitos.length < 50}
              onClick={() => setPage((p) => p + 1)}
            >
              Próxima
            </Button>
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
        selectedIds={selectedIds}
        onSuccess={() => {
          setSelectedIds([])
          loadData()
        }}
      />
    </div>
  )
}
