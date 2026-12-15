import { useState, useEffect, useCallback, useMemo } from 'react'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
import {
  Megaphone,
  Search,
  Filter,
  Send,
  Phone,
  Mail,
  Users,
  RefreshCw,
  Loader2,
  History,
  Info,
  FileText,
  X,
  UploadCloud,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  fetchContribuintesCampanha,
  type ContribuinteCampanha,
  type CampanhaFilterState,
} from '@/services/campanhas'
import { CampanhaFilters } from '@/components/campanhas/CampanhaFilters'
import { CadastroCampanhas } from '@/components/campanhas/CadastroCampanhas'
import { fetchCampanhasCadastro, type CampanhaCadastro } from '@/services/campanhas-cadastro'
import { DisparoCampanhaModal } from '@/components/campanhas/DisparoCampanhaModal'
import { HistoricoCampanhas } from '@/components/campanhas/HistoricoCampanhas'
import { UploadTxtCrcModal } from '@/components/campanhas/UploadTxtCrcModal'
import { ContatoEditor } from '@/components/ContatoEditor'
import { higienizarContatosContribuintes } from '@/services/higienizacao'
import { fetchContribuinteWithContatos } from '@/services/contribuintes'
import { Wand2, Edit, Sparkles, Tags } from 'lucide-react'
import { toast } from 'sonner'

export default function Campanhas() {
  const [activeTab, setActiveTab] = useState<'envio' | 'historico' | 'cadastro'>('envio')
  const [contribuintes, setContribuintes] = useState<ContribuinteCampanha[]>([])
  const [loading, setLoading] = useState(true)
  const [totalCount, setTotalCount] = useState(0)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  // Filters state
  const [filters, setFilters] = useState<CampanhaFilterState>({
    search: '',
    cpf: '',
    contactFilter: 'todos',
    phoneFilter: 'todos',
    emailFilter: 'todos',
    crcs: undefined,
  })
  const [searchInput, setSearchInput] = useState('')
  const [filterModalOpen, setFilterModalOpen] = useState(false)
  const [cadastros, setCadastros] = useState<CampanhaCadastro[]>([])

  // Campanhas cadastradas (para o filtro "ainda não recebeu")
  useEffect(() => {
    if (activeTab !== 'envio') return
    fetchCampanhasCadastro().then((l) => setCadastros(l.filter((c) => c.ativa)))
  }, [activeTab])
  const [uploadTxtModalOpen, setUploadTxtModalOpen] = useState(false)

  // Selection state
  const [selectedCrcs, setSelectedCrcs] = useState<number[]>([])
  const [selectAllMode, setSelectAllMode] = useState<'none' | 'page' | 'all'>('none')

  // ContatoEditor e Higienização em lote
  const [editingContribuinte, setEditingContribuinte] = useState<any>(null)
  const [higienizandoLote, setHigienizandoLote] = useState(false)

  // Disparo modal state
  const [disparoModalOpen, setDisparoModalOpen] = useState(false)

  // Debounced search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setFilters((prev) => ({ ...prev, search: searchInput }))
      setPage(1)
    }, 400)
    return () => clearTimeout(timer)
  }, [searchInput])

  // Load contribuintes based on filters and pagination
  const loadData = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetchContribuintesCampanha(filters, page, pageSize)
      if (res.error) {
        toast.error('Não foi possível carregar os contribuintes', { description: res.error })
      }
      setContribuintes(res.data)
      setTotalCount(res.total)
    } finally {
      setLoading(false)
    }
  }, [filters, page, pageSize])

  useEffect(() => {
    loadData()
  }, [loadData])

  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  // Handlers for selection
  const pageCrcs = useMemo(() => contribuintes.map((c) => c.CRC), [contribuintes])
  const isPageAllSelected =
    pageCrcs.length > 0 && pageCrcs.every((crc) => selectedCrcs.includes(crc))

  const handleSelectPageToggle = (checked: boolean) => {
    if (checked) {
      const merged = Array.from(new Set([...selectedCrcs, ...pageCrcs]))
      setSelectedCrcs(merged)
      setSelectAllMode('page')
    } else {
      setSelectedCrcs((prev) => prev.filter((crc) => !pageCrcs.includes(crc)))
      setSelectAllMode('none')
    }
  }

  const handleSelectRow = (crc: number, checked: boolean) => {
    if (checked) {
      setSelectedCrcs((prev) => [...prev, crc])
    } else {
      setSelectedCrcs((prev) => prev.filter((id) => id !== crc))
      if (selectAllMode === 'all') {
        setSelectAllMode('page')
      }
    }
  }

  const handleSelectAllFiltered = () => {
    setSelectedCrcs(pageCrcs)
    setSelectAllMode('all')
  }

  const handleClearSelection = () => {
    setSelectedCrcs([])
    setSelectAllMode('none')
  }

  const handleEditContatos = async (c: ContribuinteCampanha) => {
    try {
      const full = await fetchContribuinteWithContatos(c.CRC)
      setEditingContribuinte(
        full || {
          CRC: c.CRC,
          Nome: c.Nome || '',
          CgcCpf: c.CgcCpf || '',
          contatos: [],
        },
      )
    } catch {
      setEditingContribuinte({
        CRC: c.CRC,
        Nome: c.Nome || '',
        CgcCpf: c.CgcCpf || '',
        contatos: [],
      })
    }
  }

  const handleHigienizarSelecionados = async () => {
    const alvo = selectAllMode === 'all' ? pageCrcs : selectedCrcs
    if (alvo.length === 0) {
      toast.error('Selecione pelo menos um contribuinte para higienizar.')
      return
    }

    setHigienizandoLote(true)
    try {
      const res = await higienizarContatosContribuintes(alvo, 'Campanhas')
      toast.success(res.mensagem)
      loadData()
    } catch (e: any) {
      toast.error(e.message || 'Erro na higienização de contatos.')
    } finally {
      setHigienizandoLote(false)
    }
  }

  const handleApplyTxtFilter = (
    crcs: number[],
    mode: 'filter_and_select' | 'filter_only' | 'select_only',
  ) => {
    if (mode === 'select_only') {
      setSelectedCrcs(crcs)
      setSelectAllMode('page')
    } else if (mode === 'filter_only') {
      setFilters((prev) => ({ ...prev, crcs }))
      setPage(1)
      setSelectedCrcs([])
      setSelectAllMode('none')
    } else {
      // filter_and_select
      setFilters((prev) => ({ ...prev, crcs }))
      setSelectedCrcs(crcs)
      setSelectAllMode('all')
      setPage(1)
    }
  }

  const handleClearTxtFilter = () => {
    setFilters((prev) => ({ ...prev, crcs: undefined }))
    setPage(1)
  }

  const activeFiltersCount =
    (filters.search ? 1 : 0) +
    (filters.cpf ? 1 : 0) +
    (filters.contactFilter !== 'todos' ? 1 : 0) +
    ((filters.phoneFilter || 'todos') !== 'todos' ? 1 : 0) +
    ((filters.emailFilter || 'todos') !== 'todos' ? 1 : 0) +
    (filters.naoRecebeuCadastroId ? 1 : 0) +
    (filters.crcs && filters.crcs.length > 0 ? 1 : 0)

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      {/* Header */}
      <div className="bg-white border-b border-border px-6 py-4 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 flex items-center gap-2">
              <Megaphone className="w-6 h-6 text-primary" /> Envio de Campanhas
            </h1>
            <Badge
              variant="outline"
              className="bg-primary/5 text-primary border-primary/20 text-xs font-semibold"
            >
              REFIS 2026
            </Badge>
          </div>
          <p className="text-muted-foreground mt-0.5 text-sm">
            Dispare comunicados em massa para os contribuintes por WhatsApp e E-mail independente de
            vínculo com carteiras.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {activeTab === 'envio' && (
            <>
              <Button
                variant="outline"
                size="sm"
                onClick={handleHigienizarSelecionados}
                disabled={
                  higienizandoLote ||
                  loading ||
                  (selectAllMode !== 'all' && selectedCrcs.length === 0)
                }
                className="bg-white border-slate-300 text-slate-700 hover:bg-slate-50 flex items-center gap-1.5"
                title="Normaliza telefones e remove contatos duplicados/inválidos dos selecionados"
              >
                {higienizandoLote ? (
                  <Loader2 className="w-4 h-4 animate-spin text-primary" />
                ) : (
                  <Wand2 className="w-4 h-4 text-primary" />
                )}
                <span>
                  Higienizar ({selectAllMode === 'all' ? pageCrcs.length : selectedCrcs.length})
                </span>
              </Button>
              <Button
                onClick={() => setDisparoModalOpen(true)}
                className="bg-primary hover:bg-primary/90 text-white shadow-sm flex items-center gap-2"
                disabled={loading || (selectAllMode !== 'all' && selectedCrcs.length === 0)}
              >
                <Send className="w-4 h-4" />
                <span>
                  {selectAllMode === 'all'
                    ? `Disparar para Todos (${totalCount})`
                    : `Disparar Campanha (${selectedCrcs.length})`}
                </span>
              </Button>
            </>
          )}
        </div>
      </div>

      {/* Main Container */}
      <div className="p-4 md:p-6 w-full flex-1 flex flex-col min-h-0">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as 'envio' | 'historico' | 'cadastro')}
          className="flex flex-col h-full w-full"
        >
          <TabsList className="grid w-full grid-cols-3 max-w-[640px] mb-4 bg-slate-200/70 p-1">
            <TabsTrigger
              value="envio"
              className="flex items-center gap-2 data-[state=active]:bg-white"
            >
              <Users className="w-4 h-4" />
              <span>Novo Envio / Público</span>
            </TabsTrigger>
            <TabsTrigger
              value="historico"
              className="flex items-center gap-2 data-[state=active]:bg-white"
            >
              <History className="w-4 h-4" />
              <span>Histórico de Campanhas</span>
            </TabsTrigger>
            <TabsTrigger
              value="cadastro"
              className="flex items-center gap-2 data-[state=active]:bg-white"
            >
              <Tags className="w-4 h-4" />
              <span>Cadastro de Campanhas</span>
            </TabsTrigger>
          </TabsList>

          {/* TAB 1: NOVO ENVIO */}
          <TabsContent
            value="envio"
            className="flex-1 flex flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
          >
            {/* Toolbar com busca e filtros rápidos */}
            <div className="bg-white p-3 rounded-t-lg border border-b-0 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 shrink-0">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="relative w-full sm:w-[260px]">
                  <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Buscar por nome ou CPF..."
                    className="pl-8 h-9 text-xs bg-slate-50"
                  />
                </div>

                <Select
                  value={filters.phoneFilter || 'todos'}
                  onValueChange={(val: 'todos' | 'com' | 'sem') => {
                    setFilters((prev) => ({ ...prev, contactFilter: 'todos', phoneFilter: val }))
                    setPage(1)
                  }}
                >
                  <SelectTrigger
                    className="w-[170px] h-9 text-xs bg-slate-50"
                    aria-label="Telefone"
                  >
                    <Phone className="w-3.5 h-3.5 mr-1.5 text-emerald-600 shrink-0" />
                    <SelectValue placeholder="Telefone" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Telefone: todos</SelectItem>
                    <SelectItem value="com">Com telefone</SelectItem>
                    <SelectItem value="sem">Sem telefone</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={filters.emailFilter || 'todos'}
                  onValueChange={(val: 'todos' | 'com' | 'sem') => {
                    setFilters((prev) => ({ ...prev, contactFilter: 'todos', emailFilter: val }))
                    setPage(1)
                  }}
                >
                  <SelectTrigger className="w-[160px] h-9 text-xs bg-slate-50" aria-label="E-mail">
                    <Mail className="w-3.5 h-3.5 mr-1.5 text-blue-600 shrink-0" />
                    <SelectValue placeholder="E-mail" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">E-mail: todos</SelectItem>
                    <SelectItem value="com">Com e-mail</SelectItem>
                    <SelectItem value="sem">Sem e-mail</SelectItem>
                  </SelectContent>
                </Select>

                <Select
                  value={filters.naoRecebeuCadastroId || 'todos'}
                  onValueChange={(val) => {
                    setFilters((prev) => ({
                      ...prev,
                      naoRecebeuCadastroId: val === 'todos' ? undefined : val,
                    }))
                    setPage(1)
                  }}
                >
                  <SelectTrigger
                    className="w-[240px] h-9 text-xs bg-slate-50"
                    aria-label="Ainda não recebeu a campanha"
                  >
                    <Tags className="w-3.5 h-3.5 mr-1.5 text-primary shrink-0" />
                    <SelectValue placeholder="Campanha" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Campanha: qualquer</SelectItem>
                    {cadastros.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        Não recebeu: {c.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setUploadTxtModalOpen(true)}
                  className="h-9 text-xs bg-purple-50/70 border-purple-200 text-purple-700 hover:bg-purple-100 hover:text-purple-800"
                >
                  <UploadCloud className="w-3.5 h-3.5 mr-1.5 text-purple-600" />
                  Carregar .TXT de CRCs
                </Button>

                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setFilterModalOpen(true)}
                  className="h-9 text-xs bg-slate-50 relative"
                >
                  <Filter className="w-3.5 h-3.5 mr-1.5 text-slate-500" />
                  Filtros Avançados
                  {activeFiltersCount > 0 && (
                    <Badge className="ml-1.5 h-4 px-1 text-[10px] bg-primary text-primary-foreground">
                      {activeFiltersCount}
                    </Badge>
                  )}
                </Button>
              </div>

              <div className="flex items-center gap-2">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => loadData()}
                  disabled={loading}
                  className="h-9 text-xs"
                >
                  <RefreshCw className={`w-3.5 h-3.5 mr-1 ${loading ? 'animate-spin' : ''}`} />{' '}
                  Atualizar
                </Button>
              </div>
            </div>

            {/* Banner de Filtro por Arquivo TXT se ativo */}
            {filters.crcs && filters.crcs.length > 0 && (
              <div className="bg-purple-50 border-x border-purple-200 px-4 py-2 flex items-center justify-between text-xs text-purple-900 shrink-0">
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 text-purple-600 shrink-0" />
                  <span>
                    Filtro por Arquivo TXT aplicado: exibindo <strong>{totalCount}</strong>{' '}
                    contribuinte(s) correspondentes aos CRCs do arquivo.
                  </span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={handleClearTxtFilter}
                  className="h-6 px-2 text-xs text-purple-700 hover:text-purple-900 hover:bg-purple-100 flex items-center gap-1 font-semibold"
                >
                  <X className="w-3.5 h-3.5" /> Limpar Filtro TXT
                </Button>
              </div>
            )}

            {/* Top Grid Navigation & Selection Bar */}
            <div className="border-x bg-white px-2 py-1 shrink-0">
              <GridPaginationSelection
                selectedCount={selectAllMode === 'all' ? totalCount : selectedCrcs.length}
                totalCount={totalCount}
                currentPageCount={contribuintes.length}
                onSelectAll={handleSelectAllFiltered}
                onSelectPage={() => handleSelectPageToggle(true)}
                onDeselectAll={handleClearSelection}
                onDeselectPage={() => handleSelectPageToggle(false)}
                isPageFullySelected={contribuintes.length > 0 && isPageAllSelected}
                isAllSelected={selectAllMode === 'all'}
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

            {/* Banner de seleção total se a página inteira for selecionada */}
            {isPageAllSelected && (
              <div className="bg-primary/10 border-x border-primary/20 px-4 py-2 flex items-center justify-between text-xs text-primary font-medium shrink-0">
                <div className="flex items-center gap-2">
                  <Info className="w-4 h-4 text-primary shrink-0" />
                  {selectAllMode === 'all' ? (
                    <span>
                      Todos os <strong>{totalCount}</strong> contribuintes filtrados estão
                      selecionados para o disparo.
                    </span>
                  ) : (
                    <span>
                      Todos os <strong>{contribuintes.length}</strong> contribuintes desta página
                      estão selecionados.
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {selectAllMode !== 'all' && totalCount > contribuintes.length && (
                    <Button
                      variant="link"
                      size="sm"
                      onClick={handleSelectAllFiltered}
                      className="text-xs h-auto p-0 font-bold text-primary underline"
                    >
                      Selecionar todos os {totalCount} contribuintes filtrados
                    </Button>
                  )}
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleClearSelection}
                    className="text-xs h-6 px-2 text-slate-600 hover:text-slate-900"
                  >
                    Limpar Seleção
                  </Button>
                </div>
              </div>
            )}

            {/* Grid / Tabela de Contribuintes */}
            <div className="bg-white border rounded-b-lg shadow-sm overflow-hidden flex-1 flex flex-col">
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-xs">
                    <TableRow className="h-9">
                      <TableHead className="w-12 text-center">
                        <Checkbox
                          checked={selectAllMode === 'all' || isPageAllSelected}
                          onCheckedChange={handleSelectPageToggle}
                        />
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">
                        Contribuinte / Nome
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">CPF / CNPJ</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">
                        Telefone (WhatsApp)
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700">E-mail</TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 text-center">
                        Status Contato
                      </TableHead>
                      <TableHead className="text-xs font-bold text-slate-700 text-right w-20">
                        Ações
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="h-40 text-center">
                          <div className="flex flex-col items-center justify-center gap-2">
                            <Loader2 className="w-6 h-6 animate-spin text-primary" />
                            <span className="text-xs text-muted-foreground">
                              Carregando contribuintes...
                            </span>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : contribuintes.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center py-12 text-muted-foreground space-y-2"
                        >
                          <Users className="w-8 h-8 mx-auto text-slate-300" />
                          <p className="text-sm font-medium">Nenhum contribuinte encontrado.</p>
                          <p className="text-xs">Tente ajustar os filtros de busca acima.</p>
                        </TableCell>
                      </TableRow>
                    ) : (
                      contribuintes.map((c) => {
                        const isSelected = selectAllMode === 'all' || selectedCrcs.includes(c.CRC)
                        return (
                          <TableRow
                            key={c.CRC}
                            className={`h-11 hover:bg-slate-50/80 text-xs transition-colors ${
                              isSelected ? 'bg-primary/5' : ''
                            }`}
                          >
                            <TableCell className="text-center">
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={(checked) => handleSelectRow(c.CRC, !!checked)}
                              />
                            </TableCell>

                            <TableCell
                              className="font-semibold text-slate-900 max-w-[240px] truncate"
                              title={c.Nome || ''}
                            >
                              {c.Nome || (
                                <span className="text-muted-foreground italic font-normal">
                                  Sem Nome Cadastrado
                                </span>
                              )}
                              <div className="text-[10px] text-muted-foreground font-mono font-normal">
                                CRC: {c.CRC} {c.TpPessoa ? `• Tipo: ${c.TpPessoa}` : ''}
                              </div>
                            </TableCell>

                            <TableCell className="font-mono text-slate-600">
                              {c.CgcCpf || (
                                <span className="text-muted-foreground italic">N/I</span>
                              )}
                            </TableCell>

                            <TableCell>
                              {c.primaryPhone ? (
                                <div className="flex items-center gap-1.5 text-slate-800">
                                  <Phone className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                                  <span className="font-mono font-medium">{c.primaryPhone}</span>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">
                                  Nenhum telefone
                                </span>
                              )}
                            </TableCell>

                            <TableCell className="max-w-[200px] truncate">
                              {c.primaryEmail ? (
                                <div
                                  className="flex items-center gap-1.5 text-slate-800 truncate"
                                  title={c.primaryEmail}
                                >
                                  <Mail className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                                  <span className="truncate">{c.primaryEmail}</span>
                                </div>
                              ) : (
                                <span className="text-slate-400 italic text-[11px]">
                                  Nenhum e-mail
                                </span>
                              )}
                            </TableCell>

                            <TableCell className="text-center">
                              <div className="flex items-center justify-center gap-1.5">
                                {c.hasValidPhone ? (
                                  <Badge
                                    variant="outline"
                                    className="bg-emerald-50 text-emerald-700 border-emerald-300 text-[10px] py-0 px-1.5 font-medium"
                                    title="Telefone válido para WhatsApp"
                                  >
                                    WhatsApp
                                  </Badge>
                                ) : null}
                                {c.hasValidEmail ? (
                                  <Badge
                                    variant="outline"
                                    className="bg-blue-50 text-blue-700 border-blue-300 text-[10px] py-0 px-1.5 font-medium"
                                    title="E-mail válido"
                                  >
                                    E-mail
                                  </Badge>
                                ) : null}
                                {!c.hasValidPhone && !c.hasValidEmail ? (
                                  <Badge
                                    variant="outline"
                                    className="bg-slate-100 text-slate-500 border-slate-300 text-[10px] py-0 px-1.5"
                                  >
                                    Sem Contato
                                  </Badge>
                                ) : null}
                              </div>
                            </TableCell>

                            <TableCell className="text-right">
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 w-7 p-0 text-slate-600 hover:text-primary"
                                onClick={() => handleEditContatos(c)}
                                title="Editar contatos / Enriquecer Assertiva / Higienizar"
                              >
                                <Edit className="w-3.5 h-3.5" />
                              </Button>
                            </TableCell>
                          </TableRow>
                        )
                      })
                    )}
                  </TableBody>
                </Table>
              </div>

              {/* Paginação e Resumo */}
              <div className="p-3 border-t bg-slate-50/80 shrink-0">
                <GridPaginationSelection
                  selectedCount={selectAllMode === 'all' ? totalCount : selectedCrcs.length}
                  totalCount={totalCount}
                  currentPageCount={contribuintes.length}
                  onSelectAll={handleSelectAllFiltered}
                  onSelectPage={() => handleSelectPageToggle(true)}
                  onDeselectAll={handleClearSelection}
                  onDeselectPage={() => handleSelectPageToggle(false)}
                  isPageFullySelected={contribuintes.length > 0 && isPageAllSelected}
                  isAllSelected={selectAllMode === 'all'}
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
            </div>
          </TabsContent>

          {/* TAB 2: HISTÓRICO DE CAMPANHAS */}
          <TabsContent
            value="historico"
            className="flex-1 flex flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
          >
            <div className="bg-white border rounded-lg shadow-sm overflow-hidden flex-1 flex flex-col">
              <HistoricoCampanhas />
            </div>
          </TabsContent>
          {/* TAB 3: CADASTRO DE CAMPANHAS */}
          <TabsContent
            value="cadastro"
            className="flex-1 flex flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
          >
            {activeTab === 'cadastro' && (
              <CadastroCampanhas
                onEnviarParaQuemFaltou={(c) => {
                  setFilters((prev) => ({ ...prev, naoRecebeuCadastroId: c.id }))
                  setPage(1)
                  setSelectedCrcs([])
                  setSelectAllMode('none')
                  setActiveTab('envio')
                  toast.info(`Mostrando só quem ainda não recebeu "${c.nome}".`)
                }}
              />
            )}
          </TabsContent>
        </Tabs>
      </div>

      {/* Modal de Upload de TXT de CRCs */}
      <UploadTxtCrcModal
        open={uploadTxtModalOpen}
        onOpenChange={setUploadTxtModalOpen}
        onApplyTxtFilter={handleApplyTxtFilter}
      />

      {/* Modal de Filtros Avançados */}
      <CampanhaFilters
        open={filterModalOpen}
        onOpenChange={setFilterModalOpen}
        currentFilters={filters}
        onApply={(newFilters) => {
          setFilters(newFilters)
          setFilterModalOpen(false)
          setPage(1)
        }}
      />

      {/* Modal de Disparo de Campanha */}
      <DisparoCampanhaModal
        open={disparoModalOpen}
        onOpenChange={setDisparoModalOpen}
        selectedCrcs={selectedCrcs}
        totalTargetCount={totalCount}
        isAllSelected={selectAllMode === 'all'}
        filters={filters}
        onSuccess={() => {
          setActiveTab('historico')
          handleClearSelection()
        }}
      />

      {/* Editor de Contatos + Higienização + Assertiva individual */}
      {editingContribuinte && (
        <ContatoEditor
          contribuinte={editingContribuinte}
          onClose={() => setEditingContribuinte(null)}
          onSaved={() => {
            setEditingContribuinte(null)
            loadData()
          }}
          origemAudit="Campanhas"
        />
      )}
    </div>
  )
}
