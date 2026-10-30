import { useState, useMemo } from 'react'
import { useAuth } from '@/hooks/use-auth'
import {
  Landmark,
  Search,
  Filter,
  Download,
  Loader2,
  AlertCircle,
  Building2,
  Calendar,
  Layers,
  CheckCircle2,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  RotateCcw,
  FileSpreadsheet,
  Briefcase,
} from 'lucide-react'
import { GerarCarteiraModal } from '@/components/debitos/GerarCarteiraModal'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Checkbox } from '@/components/ui/checkbox'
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
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
import {
  consultarCarteiraDebitos,
  CarteiraDebitoItem,
  SetorOrigemType,
  SituacaoParcelaType,
  formatMoedaToApi,
} from '@/services/tributario'

type SortField =
  | 'IdOrigem'
  | 'SetorOrigem'
  | 'TotalDebito'
  | 'QtdParcelas'
  | 'ExercicioMaisAntigo'
  | 'ExercicioMaisRecente'

type SortDirection = 'asc' | 'desc'

export default function CarteiraDebitos() {
  const { canManageWallets } = useAuth()

  // Filtros
  const [setorOrigem, setSetorOrigem] = useState<SetorOrigemType>('Imobiliario')
  const [exercicioIni, setExercicioIni] = useState('')
  const [exercicioFim, setExercicioFim] = useState('')
  const [situacoes, setSituacoes] = useState<SituacaoParcelaType[]>(['Dividaativa', 'Ajuizada'])
  const [tributos, setTributos] = useState('')
  const [idOrigemIni, setIdOrigemIni] = useState('')
  const [idOrigemFim, setIdOrigemFim] = useState('')
  const [valorMin, setValorMin] = useState('')
  const [valorMax, setValorMax] = useState('')

  // Estados de consulta e dados
  const [loading, setLoading] = useState(false)
  const [hasSearched, setHasSearched] = useState(false)
  const [dados, setDados] = useState<CarteiraDebitoItem[]>([])
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Paginação e Ordenação
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)
  const [sortField, setSortField] = useState<SortField>('TotalDebito')
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc')

  // Seleção de linhas (usando Set de IdOrigem)
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [gerarCarteiraOpen, setGerarCarteiraOpen] = useState(false)

  // Converte a faixa de exercícios (inicial e final) em lista de anos
  const getExerciciosDaFaixa = (): string[] => {
    const iniTrim = exercicioIni.trim()
    const fimTrim = exercicioFim.trim()

    if (!iniTrim && !fimTrim) return []

    const iniNum = parseInt(iniTrim, 10)
    const fimNum = parseInt(fimTrim, 10)

    if (!isNaN(iniNum) && !isNaN(fimNum)) {
      const minAno = Math.min(iniNum, fimNum)
      const maxAno = Math.max(iniNum, fimNum)
      const anos: string[] = []
      for (let y = minAno; y <= maxAno; y++) {
        anos.push(String(y))
      }
      return anos
    }

    if (!isNaN(iniNum)) return [String(iniNum)]
    if (!isNaN(fimNum)) return [String(fimNum)]
    return []
  }

  // Alternar situação
  const handleToggleSituacao = (sit: SituacaoParcelaType) => {
    setSituacoes((prev) => (prev.includes(sit) ? prev.filter((s) => s !== sit) : [...prev, sit]))
  }

  // Resetar filtros para o padrão
  const handleResetFilters = () => {
    setSetorOrigem('Imobiliario')
    setExercicioIni('')
    setExercicioFim('')
    setSituacoes(['Dividaativa', 'Ajuizada'])
    setTributos('')
    setIdOrigemIni('')
    setIdOrigemFim('')
    setValorMin('')
    setValorMax('')
  }

  // Formatação de entrada de moeda
  const handleCurrencyInput = (value: string, setter: (val: string) => void) => {
    // Permite digitação com números, vírgula e ponto
    const clean = value.replace(/[^\d.,]/g, '')
    setter(clean)
  }

  // Validação dos filtros
  const validateFilters = (): string | null => {
    if (situacoes.length === 0) {
      return 'Selecione ao menos uma situação da parcela (Normal, Dívida Ativa ou Ajuizada).'
    }

    if (exercicioIni.trim() && exercicioFim.trim()) {
      const ini = parseInt(exercicioIni.trim(), 10)
      const fim = parseInt(exercicioFim.trim(), 10)
      if (isNaN(ini) || isNaN(fim)) {
        return 'Os campos de exercício devem conter anos numéricos válidos (ex: 2018 a 2026).'
      }
      if (ini > fim) {
        return 'O Exercício Inicial deve ser menor ou igual ao Exercício Final.'
      }
    } else if (exercicioIni.trim() && isNaN(parseInt(exercicioIni.trim(), 10))) {
      return 'O Exercício Inicial deve ser um ano numérico válido (ex: 2020).'
    } else if (exercicioFim.trim() && isNaN(parseInt(exercicioFim.trim(), 10))) {
      return 'O Exercício Final deve ser um ano numérico válido (ex: 2026).'
    }

    if (idOrigemIni.trim() && idOrigemFim.trim()) {
      const ini = parseInt(idOrigemIni.trim(), 10)
      const fim = parseInt(idOrigemFim.trim(), 10)
      if (!isNaN(ini) && !isNaN(fim) && ini > fim) {
        return 'O Cadastro Inicial deve ser menor ou igual ao Cadastro Final.'
      }
    }

    const vMin = formatMoedaToApi(valorMin)
    const vMax = formatMoedaToApi(valorMax)
    if (vMin && vMax) {
      const minNum = parseFloat(vMin)
      const maxNum = parseFloat(vMax)
      if (!isNaN(minNum) && !isNaN(maxNum) && minNum > maxNum) {
        return 'O Valor Mínimo deve ser menor ou igual ao Valor Máximo.'
      }
    }

    return null
  }

  // Executar busca
  const handleConsultar = async () => {
    const validationError = validateFilters()
    if (validationError) {
      toast.error('Filtros inválidos', { description: validationError })
      return
    }

    setLoading(true)
    setErrorMessage(null)
    setSelectedIds(new Set())
    setCurrentPage(1)

    try {
      const anos = getExerciciosDaFaixa()
      const res = await consultarCarteiraDebitos({
        setorOrigem,
        exercicios: anos,
        situacoes,
        tributos,
        idOrigemIni,
        idOrigemFim,
        valorMin,
        valorMax,
      })

      setHasSearched(true)

      if (!res.sucesso) {
        const msg = res.erro?.mensagem || 'Erro ao consultar débitos na API tributária.'
        setErrorMessage(msg)
        setDados([])
        toast.error('Falha na consulta', { description: msg })
      } else {
        const lista = res.dados || []
        setDados(lista)
        if (lista.length === 0) {
          toast.info('Nenhum débito encontrado para os filtros informados.')
        } else {
          toast.success(`${lista.length} cadastro(s) retornado(s) com sucesso.`)
        }
      }
    } catch (err: any) {
      const msg = err.message || 'Erro inesperado na consulta.'
      setErrorMessage(msg)
      setDados([])
      toast.error('Erro na consulta', { description: msg })
    } finally {
      setLoading(false)
    }
  }

  // Ordenação
  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'))
    } else {
      setSortField(field)
      setSortDirection(field === 'TotalDebito' ? 'desc' : 'asc')
    }
  }

  const sortedDados = useMemo(() => {
    return [...dados].sort((a, b) => {
      let valA: any = a[sortField]
      let valB: any = b[sortField]

      if (valA === valB) return 0
      if (valA === null || valA === undefined) return 1
      if (valB === null || valB === undefined) return -1

      if (sortDirection === 'asc') {
        return valA > valB ? 1 : -1
      }
      return valA < valB ? 1 : -1
    })
  }, [dados, sortField, sortDirection])

  // Paginação
  const totalRecords = sortedDados.length
  const totalPages = Math.ceil(totalRecords / pageSize) || 1
  const paginatedDados = useMemo(() => {
    const start = (currentPage - 1) * pageSize
    return sortedDados.slice(start, start + pageSize)
  }, [sortedDados, currentPage, pageSize])

  // Métricas de resumo
  const summary = useMemo(() => {
    const totalCadastros = dados.length
    const totalValor = dados.reduce((acc, item) => acc + (Number(item.TotalDebito) || 0), 0)
    const totalParcelas = dados.reduce((acc, item) => acc + (Number(item.QtdParcelas) || 0), 0)
    return {
      totalCadastros,
      totalValor,
      totalParcelas,
    }
  }, [dados])

  // Ações de seleção da GridPaginationSelection
  const handleSelectAll = () => {
    const all = new Set<number>(dados.map((d) => d.IdOrigem))
    setSelectedIds(all)
  }

  const handleSelectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      paginatedDados.forEach((d) => next.add(d.IdOrigem))
      return next
    })
  }

  const handleDeselectPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      paginatedDados.forEach((d) => next.delete(d.IdOrigem))
      return next
    })
  }

  const handleDeselectAll = () => {
    setSelectedIds(new Set())
  }

  const isPageFullySelected =
    paginatedDados.length > 0 && paginatedDados.every((d) => selectedIds.has(d.IdOrigem))
  const isAllSelected = totalRecords > 0 && selectedIds.size === totalRecords

  const toggleSelectRow = (idOrigem: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(idOrigem)) next.delete(idOrigem)
      else next.add(idOrigem)
      return next
    })
  }

  // Exportação CSV/Excel
  const handleExportCsv = () => {
    const exportList =
      selectedIds.size > 0 ? sortedDados.filter((d) => selectedIds.has(d.IdOrigem)) : sortedDados

    if (exportList.length === 0) {
      toast.error('Nenhum registro para exportar.')
      return
    }

    const headers = [
      'Cadastro (IdOrigem)',
      'Setor',
      'Total do Debito (R$)',
      'Qtd Parcelas',
      'Exercicio Mais Antigo',
      'Exercicio Mais Recente',
    ]

    const rows = exportList.map((d) => [
      d.IdOrigem,
      d.SetorOrigem,
      (Number(d.TotalDebito) || 0).toFixed(2).replace('.', ','),
      d.QtdParcelas,
      d.ExercicioMaisAntigo ?? '',
      d.ExercicioMaisRecente ?? '',
    ])

    const csvContent =
      '\uFEFF' + [headers.join(';'), ...rows.map((row) => row.join(';'))].join('\r\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.setAttribute('href', url)
    const dateStr = new Date().toISOString().slice(0, 10)
    link.setAttribute('download', `carteira_debitos_${setorOrigem.toLowerCase()}_${dateStr}.csv`)
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)

    toast.success(`${exportList.length} registro(s) exportado(s) com sucesso!`)
  }

  // Formatador de Moeda
  const formatCurrencyPtBr = (val: number) => {
    return new Intl.NumberFormat('pt-BR', {
      style: 'currency',
      currency: 'BRL',
    }).format(val || 0)
  }

  const renderSortIndicator = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 opacity-60" />
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-primary" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-primary" />
    )
  }

  return (
    <div className="p-6 max-w-7xl mx-auto w-full flex flex-col space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Search className="w-8 h-8 text-primary" />
            Pesquisar débitos
          </h1>
          <p className="text-muted-foreground mt-1">
            Pesquise e consulte débitos fiscais diretamente do sistema tributário municipal de
            Ourinhos para gerar carteiras de cobrança.
          </p>
        </div>
      </div>

      {/* Card de Filtros */}
      <Card>
        <CardHeader className="pb-4">
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg flex items-center gap-2">
              <Filter className="w-5 h-5 text-primary" />
              Parâmetros de Consulta
            </CardTitle>
            <Button
              variant="ghost"
              size="sm"
              onClick={handleResetFilters}
              className="text-xs text-muted-foreground hover:text-foreground"
            >
              <RotateCcw className="w-3.5 h-3.5 mr-1" />
              Limpar Filtros
            </Button>
          </div>
          <CardDescription>
            Defina o setor, exercícios, situação e faixas de valores para consultar a carteira.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          {/* Linha 1: Setor, Tributos, Cadastros */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            {/* Setor */}
            <div className="space-y-2">
              <Label className="text-xs font-semibold flex items-center gap-1">
                <Building2 className="w-3.5 h-3.5 text-primary" />
                Setor de Origem *
              </Label>
              <Select
                value={setorOrigem}
                onValueChange={(val) => setSetorOrigem(val as SetorOrigemType)}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Imobiliario">Imobiliário (IPTU)</SelectItem>
                  <SelectItem value="Mobiliario">Mobiliário (ISS/Taxas)</SelectItem>
                  <SelectItem value="Contribuintes">Contribuintes (Geral)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {/* Tributos */}
            <div className="space-y-2">
              <Label htmlFor="tributos" className="text-xs font-semibold">
                Códigos de Tributo (opcional)
              </Label>
              <Input
                id="tributos"
                placeholder="Ex: 1, 3, 10"
                value={tributos}
                onChange={(e) => setTributos(e.target.value)}
                className="bg-white"
              />
              <span className="text-[11px] text-muted-foreground">Separados por vírgula</span>
            </div>

            {/* Cadastro Inicial */}
            <div className="space-y-2">
              <Label htmlFor="idOrigemIni" className="text-xs font-semibold">
                Cadastro Inicial (IdOrigem)
              </Label>
              <Input
                id="idOrigemIni"
                type="number"
                placeholder="Ex: 1"
                value={idOrigemIni}
                onChange={(e) => setIdOrigemIni(e.target.value)}
                className="bg-white"
              />
            </div>

            {/* Cadastro Final */}
            <div className="space-y-2">
              <Label htmlFor="idOrigemFim" className="text-xs font-semibold">
                Cadastro Final (IdOrigem)
              </Label>
              <Input
                id="idOrigemFim"
                type="number"
                placeholder="Ex: 5000"
                value={idOrigemFim}
                onChange={(e) => setIdOrigemFim(e.target.value)}
                className="bg-white"
              />
            </div>
          </div>

          {/* Linha 2: Faixas de Valores e Situação */}
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-border/50">
            {/* Valor Mínimo */}
            <div className="space-y-2">
              <Label htmlFor="valorMin" className="text-xs font-semibold">
                Valor Mínimo Débito Total (R$)
              </Label>
              <Input
                id="valorMin"
                placeholder="0,00"
                value={valorMin}
                onChange={(e) => handleCurrencyInput(e.target.value, setValorMin)}
                className="bg-white font-mono"
              />
            </div>

            {/* Valor Máximo */}
            <div className="space-y-2">
              <Label htmlFor="valorMax" className="text-xs font-semibold">
                Valor Máximo Débito Total (R$)
              </Label>
              <Input
                id="valorMax"
                placeholder="0,00"
                value={valorMax}
                onChange={(e) => handleCurrencyInput(e.target.value, setValorMax)}
                className="bg-white font-mono"
              />
            </div>

            {/* Situação da Parcela (Checkboxes) */}
            <div className="space-y-2 md:col-span-2">
              <Label className="text-xs font-semibold flex items-center gap-1">
                <Layers className="w-3.5 h-3.5 text-primary" />
                Situação da Parcela *
              </Label>
              <div className="flex flex-wrap items-center gap-4 p-2.5 rounded-lg border bg-white">
                <label className="flex items-center space-x-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={situacoes.includes('Normal')}
                    onCheckedChange={() => handleToggleSituacao('Normal')}
                  />
                  <span>Normal</span>
                </label>
                <label className="flex items-center space-x-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={situacoes.includes('Dividaativa')}
                    onCheckedChange={() => handleToggleSituacao('Dividaativa')}
                  />
                  <span className="font-medium text-amber-700">Dívida Ativa</span>
                </label>
                <label className="flex items-center space-x-2 text-xs cursor-pointer">
                  <Checkbox
                    checked={situacoes.includes('Ajuizada')}
                    onCheckedChange={() => handleToggleSituacao('Ajuizada')}
                  />
                  <span className="font-medium text-red-700">Ajuizada</span>
                </label>
              </div>
            </div>
          </div>

          {/* Linha 3: Faixa de Exercícios (Inicial e Final) */}
          <div className="space-y-2 pt-2 border-t border-border/50">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-semibold flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-primary" />
                Faixa de Exercícios (Anos)
              </Label>
              {(exercicioIni || exercicioFim) && (
                <Button
                  type="button"
                  variant="link"
                  size="sm"
                  className="h-auto p-0 text-xs text-muted-foreground hover:text-foreground"
                  onClick={() => {
                    setExercicioIni('')
                    setExercicioFim('')
                  }}
                >
                  Limpar faixa
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4 items-center">
              <div className="space-y-1.5">
                <Label htmlFor="exercicioIni" className="text-xs text-muted-foreground">
                  Exercício Inicial
                </Label>
                <Input
                  id="exercicioIni"
                  type="number"
                  placeholder="Ex: 2015"
                  min={1900}
                  max={2100}
                  value={exercicioIni}
                  onChange={(e) => setExercicioIni(e.target.value)}
                  className="bg-white font-mono"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="exercicioFim" className="text-xs text-muted-foreground">
                  Exercício Final
                </Label>
                <Input
                  id="exercicioFim"
                  type="number"
                  placeholder={`Ex: ${new Date().getFullYear()}`}
                  min={1900}
                  max={2100}
                  value={exercicioFim}
                  onChange={(e) => setExercicioFim(e.target.value)}
                  className="bg-white font-mono"
                />
              </div>

              <div className="sm:col-span-2 text-xs text-muted-foreground pt-1 sm:pt-5">
                {exercicioIni && exercicioFim ? (
                  <span>
                    Faixa definida:{' '}
                    <strong className="text-foreground font-mono">
                      {exercicioIni} a {exercicioFim}
                    </strong>{' '}
                    ({getExerciciosDaFaixa().length} anos serão consultados)
                  </span>
                ) : exercicioIni ? (
                  <span>
                    Apenas exercício{' '}
                    <strong className="text-foreground font-mono">{exercicioIni}</strong>
                  </span>
                ) : exercicioFim ? (
                  <span>
                    Apenas exercício{' '}
                    <strong className="text-foreground font-mono">{exercicioFim}</strong>
                  </span>
                ) : (
                  <span className="italic">
                    Deixe em branco para consultar todos os exercícios disponíveis.
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Botão de Consulta */}
          <div className="flex justify-end pt-2">
            <Button
              onClick={handleConsultar}
              disabled={loading}
              size="lg"
              className="w-full sm:w-auto px-8"
            >
              {loading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Consultando API Tributária...
                </>
              ) : (
                <>
                  <Search className="w-4 h-4 mr-2" />
                  Consultar Débitos
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Alerta de Erro */}
      {errorMessage && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Erro na consulta da Carteira</AlertTitle>
          <AlertDescription className="text-xs font-mono whitespace-pre-wrap break-words mt-1">
            {errorMessage}
          </AlertDescription>
        </Alert>
      )}

      {/* Cards de Resumo */}
      {hasSearched && !errorMessage && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Card className="bg-white border-l-4 border-l-primary shadow-sm">
            <CardHeader className="py-3 px-4">
              <CardDescription className="text-xs uppercase font-medium">
                Cadastros Encontrados
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-slate-900">
                {summary.totalCadastros.toLocaleString('pt-BR')}
              </CardTitle>
            </CardHeader>
          </Card>

          <Card className="bg-white border-l-4 border-l-emerald-600 shadow-sm">
            <CardHeader className="py-3 px-4">
              <CardDescription className="text-xs uppercase font-medium">
                Valor Total dos Débitos
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-emerald-600 font-mono">
                {formatCurrencyPtBr(summary.totalValor)}
              </CardTitle>
            </CardHeader>
          </Card>

          <Card className="bg-white border-l-4 border-l-blue-600 shadow-sm">
            <CardHeader className="py-3 px-4">
              <CardDescription className="text-xs uppercase font-medium">
                Total de Parcelas
              </CardDescription>
              <CardTitle className="text-2xl font-bold text-blue-600">
                {summary.totalParcelas.toLocaleString('pt-BR')}
              </CardTitle>
            </CardHeader>
          </Card>
        </div>
      )}

      {/* Grid de Resultados */}
      {hasSearched && (
        <Card>
          <CardHeader className="pb-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <CardTitle className="text-lg">Resultado Consolidado por Cadastro</CardTitle>
                <CardDescription>
                  {totalRecords === 0
                    ? 'Nenhum débito retornado.'
                    : `Exibindo ${paginatedDados.length} de ${totalRecords} cadastro(s).`}
                </CardDescription>
              </div>

              {totalRecords > 0 && (
                <div className="flex items-center gap-2 flex-wrap">
                  {canManageWallets && (
                    <Button
                      variant="default"
                      size="sm"
                      onClick={() => {
                        if (selectedIds.size === 0) {
                          toast.warning('Selecione ao menos um cadastro para gerar a carteira.')
                          return
                        }
                        setGerarCarteiraOpen(true)
                      }}
                      disabled={selectedIds.size === 0}
                      className="gap-1.5 bg-primary hover:bg-primary/90 text-white font-semibold"
                    >
                      <Briefcase className="w-4 h-4" />
                      Gerar Carteira de Cobrança ({selectedIds.size})
                    </Button>
                  )}

                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleExportCsv}
                    className="gap-1.5 bg-white text-emerald-700 hover:bg-emerald-50 border-emerald-300"
                  >
                    <FileSpreadsheet className="w-4 h-4 text-emerald-600" />
                    <Download className="w-3.5 h-3.5" />
                    {selectedIds.size > 0
                      ? `Exportar Selecionados (${selectedIds.size})`
                      : 'Exportar CSV / Excel'}
                  </Button>
                </div>
              )}
            </div>
          </CardHeader>

          <CardContent className="space-y-4">
            {totalRecords === 0 ? (
              <div className="py-12 text-center text-muted-foreground flex flex-col items-center justify-center space-y-2">
                <CheckCircle2 className="w-10 h-10 text-muted-foreground/40" />
                <p className="text-base font-medium">
                  Nenhum débito encontrado para os filtros informados.
                </p>
                <p className="text-xs text-muted-foreground">
                  Tente alterar os exercícios, o setor ou os limites de valor.
                </p>
              </div>
            ) : (
              <>
                <div className="rounded-md border overflow-x-auto bg-white">
                  <Table>
                    <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                      <TableRow>
                        <TableHead className="w-12 text-center">
                          <Checkbox
                            checked={isPageFullySelected}
                            onCheckedChange={() =>
                              isPageFullySelected ? handleDeselectPage() : handleSelectPage()
                            }
                            aria-label="Selecionar página atual"
                          />
                        </TableHead>
                        <TableHead
                          className="cursor-pointer select-none hover:bg-slate-100 transition-colors"
                          onClick={() => handleSort('IdOrigem')}
                        >
                          <div className="flex items-center gap-1 font-semibold">
                            <span>Cadastro (IdOrigem)</span>
                            {renderSortIndicator('IdOrigem')}
                          </div>
                        </TableHead>
                        <TableHead
                          className="cursor-pointer select-none hover:bg-slate-100 transition-colors"
                          onClick={() => handleSort('SetorOrigem')}
                        >
                          <div className="flex items-center gap-1 font-semibold">
                            <span>Setor</span>
                            {renderSortIndicator('SetorOrigem')}
                          </div>
                        </TableHead>
                        <TableHead
                          className="cursor-pointer select-none text-right hover:bg-slate-100 transition-colors"
                          onClick={() => handleSort('TotalDebito')}
                        >
                          <div className="flex items-center justify-end gap-1 font-semibold">
                            <span>Total do Débito</span>
                            {renderSortIndicator('TotalDebito')}
                          </div>
                        </TableHead>
                        <TableHead
                          className="cursor-pointer select-none text-center hover:bg-slate-100 transition-colors"
                          onClick={() => handleSort('QtdParcelas')}
                        >
                          <div className="flex items-center justify-center gap-1 font-semibold">
                            <span>Qtd. Parcelas</span>
                            {renderSortIndicator('QtdParcelas')}
                          </div>
                        </TableHead>
                        <TableHead
                          className="cursor-pointer select-none text-center hover:bg-slate-100 transition-colors"
                          onClick={() => handleSort('ExercicioMaisAntigo')}
                        >
                          <div className="flex items-center justify-center gap-1 font-semibold">
                            <span>Exercício Mais Antigo</span>
                            {renderSortIndicator('ExercicioMaisAntigo')}
                          </div>
                        </TableHead>
                        <TableHead
                          className="cursor-pointer select-none text-center hover:bg-slate-100 transition-colors"
                          onClick={() => handleSort('ExercicioMaisRecente')}
                        >
                          <div className="flex items-center justify-center gap-1 font-semibold">
                            <span>Exercício Mais Recente</span>
                            {renderSortIndicator('ExercicioMaisRecente')}
                          </div>
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {paginatedDados.map((row) => {
                        const isSelected = selectedIds.has(row.IdOrigem)
                        return (
                          <TableRow
                            key={`${row.IdOrigem}-${row.SetorOrigem}`}
                            className={isSelected ? 'bg-primary/5' : undefined}
                          >
                            <TableCell className="text-center">
                              <Checkbox
                                checked={isSelected}
                                onCheckedChange={() => toggleSelectRow(row.IdOrigem)}
                                aria-label={`Selecionar cadastro ${row.IdOrigem}`}
                              />
                            </TableCell>
                            <TableCell className="font-semibold text-slate-900 font-mono">
                              #{row.IdOrigem}
                            </TableCell>
                            <TableCell>
                              <Badge variant="outline" className="text-xs bg-slate-50">
                                {row.SetorOrigem}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-right font-mono font-semibold text-emerald-700">
                              {formatCurrencyPtBr(row.TotalDebito)}
                            </TableCell>
                            <TableCell className="text-center font-mono">
                              <Badge variant="secondary" className="font-mono">
                                {row.QtdParcelas}
                              </Badge>
                            </TableCell>
                            <TableCell className="text-center font-mono text-slate-600">
                              {row.ExercicioMaisAntigo || '—'}
                            </TableCell>
                            <TableCell className="text-center font-mono text-slate-600">
                              {row.ExercicioMaisRecente || '—'}
                            </TableCell>
                          </TableRow>
                        )
                      })}
                    </TableBody>
                  </Table>
                </div>

                {/* Paginação padronizada */}
                <GridPaginationSelection
                  totalCount={totalRecords}
                  currentPageCount={paginatedDados.length}
                  selectedCount={selectedIds.size}
                  currentPage={currentPage}
                  totalPages={totalPages}
                  pageSize={pageSize}
                  onPageChange={(p) => setCurrentPage(p)}
                  onPageSizeChange={(s) => {
                    setPageSize(s)
                    setCurrentPage(1)
                  }}
                  onSelectAll={handleSelectAll}
                  onSelectPage={handleSelectPage}
                  onDeselectAll={handleDeselectAll}
                  onDeselectPage={handleDeselectPage}
                  isPageFullySelected={isPageFullySelected}
                  isAllSelected={isAllSelected}
                  pageSizeOptions={[10, 20, 50, 100]}
                  itemName="cadastros"
                />
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Modal para gerar carteira a partir da seleção */}
      <GerarCarteiraModal
        open={gerarCarteiraOpen}
        onOpenChange={setGerarCarteiraOpen}
        selectedItens={dados.filter((d) => selectedIds.has(d.IdOrigem))}
        filtros={{
          setorOrigem,
          exercicios: getExerciciosDaFaixa(),
          situacoes,
          tributos,
          idOrigemIni,
          idOrigemFim,
          valorMin,
          valorMax,
        }}
        onSuccess={() => {
          setSelectedIds(new Set())
        }}
      />
    </div>
  )
}
