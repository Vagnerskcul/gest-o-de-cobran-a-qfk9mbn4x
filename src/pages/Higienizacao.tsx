import { useEffect, useState, useMemo, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
import { Wand2, Loader2, Search, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import {
  fetchContribuintes,
  addContato,
  logHigienizacao,
  type ContribuinteWithContatos,
} from '@/services/contribuintes'
import { parsePhones, parseEmails, formatContactLabel } from '@/lib/parse-contacts'
import { ContatoEditor } from '@/components/ContatoEditor'

const PAGE_SIZE = 50

export default function Higienizacao() {
  const [contribuintes, setContribuintes] = useState<ContribuinteWithContatos[]>([])
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCrcs, setSelectedCrcs] = useState<number[]>([])
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [carteirasOpts, setCarteirasOpts] = useState<any[]>([])
  const [selectedCarteira, setSelectedCarteira] = useState('todas')
  const [editing, setEditing] = useState<ContribuinteWithContatos | null>(null)
  const { toast } = useToast()

  useEffect(() => {
    const t = setTimeout(() => {
      setSearchTerm(searchInput)
      setPage(1)
    }, 400)
    return () => clearTimeout(t)
  }, [searchInput])

  useEffect(() => {
    supabase
      .from('carteiras')
      .select('id, nome')
      .order('created_at', { ascending: false })
      .then(({ data }) => setCarteirasOpts(data || []))
  }, [])

  const loadLogs = useCallback(async () => {
    const { data } = await supabase
      .from('logs_higienizacao')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    setLogs(data || [])
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    const result = await fetchContribuintes(page, PAGE_SIZE, searchTerm, selectedCarteira)
    setContribuintes(result.data || [])
    setTotalCount(result.count)
    await loadLogs()
    setLoading(false)
  }, [page, searchTerm, selectedCarteira, loadLogs])

  useEffect(() => {
    loadData()
  }, [loadData])

  const [pageSize, setPageSize] = useState(20)
  const totalPages = Math.max(1, Math.ceil(totalCount / pageSize))

  const suggestions = useMemo(() => {
    return contribuintes
      .map((c) => {
        const parsed = [...parsePhones(c.Telefones), ...parseEmails(c.Email)]
        const existingVals = (c.contatos || []).map((ct) => ct.valor)
        const newParsed = parsed.filter((p) => !existingVals.includes(p.val))
        if (newParsed.length === 0) return null
        return {
          ...c,
          parsed: newParsed,
          sugestaoStr: newParsed.map((p) => `${p.val} (${formatContactLabel(p.type)})`).join(' ; '),
        }
      })
      .filter(Boolean) as (ContribuinteWithContatos & { parsed: any[]; sugestaoStr: string })[]
  }, [contribuintes])

  const handleApply = async () => {
    if (selectedCrcs.length === 0) return
    const updates = suggestions.filter((s) => selectedCrcs.includes(s.CRC))
    const { data: userData } = await supabase.auth.getUser()
    for (const u of updates) {
      for (const p of u.parsed) {
        if (!p.val.trim()) continue
        await addContato(u.CRC, p.type, p.val, p === u.parsed[0])
      }
      await logHigienizacao(
        u.CRC,
        'correcao_manual',
        { original_tel: u.Telefones, original_email: u.Email, parsed: u.parsed },
        userData?.user?.id,
      )
      const hasPhone = u.parsed.some((p) => p.type !== 'email')
      const hasEmail = u.parsed.some((p) => p.type === 'email')
      const payload: any = {}
      if (hasPhone && u.Telefones) payload.Telefones = null
      if (hasEmail && u.Email) payload.Email = null
      if (Object.keys(payload).length > 0)
        await supabase.from('Contribuintes').update(payload).eq('CRC', u.CRC)
    }
    toast({ title: 'Sucesso', description: `${updates.length} correções aplicadas.` })
    setSelectedCrcs([])
    loadData()
  }

  const allChecked = suggestions.length > 0 && selectedCrcs.length === suggestions.length

  const handleSelectAll = () => {
    setSelectedCrcs(suggestions.map((s) => s.CRC))
  }

  const handleDeselectAll = () => {
    setSelectedCrcs([])
  }

  const handleSelectPage = () => {
    setSelectedCrcs(suggestions.map((s) => s.CRC))
  }

  const handleDeselectPage = () => {
    setSelectedCrcs([])
  }

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <Wand2 className="w-6 h-6 text-primary" /> Higienização
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Corrija dados legados validando e normalizando os contatos.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar por nome, CPF..."
              className="pl-8 w-[220px] bg-white"
            />
          </div>
          <Select
            value={selectedCarteira}
            onValueChange={(v) => {
              setSelectedCarteira(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[180px] bg-white">
              <SelectValue placeholder="Carteira" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as Carteiras</SelectItem>
              {carteirasOpts.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="p-4 md:p-6 w-full flex-1 flex flex-col min-h-0">
        <Tabs defaultValue="correcoes" className="flex flex-col h-full w-full">
          <TabsList className="grid w-full grid-cols-2 max-w-[400px] mb-4">
            <TabsTrigger value="correcoes">Correções ({suggestions.length})</TabsTrigger>
            <TabsTrigger value="historico">Histórico</TabsTrigger>
          </TabsList>

          <TabsContent
            value="correcoes"
            className="flex-1 flex flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
          >
            <div className="space-y-3 mb-3">
              <GridPaginationSelection
                selectedCount={selectedCrcs.length}
                totalCount={totalCount}
                currentPageCount={suggestions.length}
                onSelectAll={handleSelectAll}
                onSelectPage={handleSelectPage}
                onDeselectAll={handleDeselectAll}
                onDeselectPage={handleDeselectPage}
                isPageFullySelected={allChecked}
                isAllSelected={selectedCrcs.length > 0 && selectedCrcs.length === totalCount}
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

              {selectedCrcs.length > 0 && (
                <div className="flex items-center justify-between bg-primary/5 border border-primary/20 rounded-lg p-2.5">
                  <span className="text-xs font-semibold text-primary">
                    {selectedCrcs.length} sugestão(ões) marcada(s) para aplicação
                  </span>
                  <Button
                    onClick={handleApply}
                    disabled={selectedCrcs.length === 0 || loading}
                    className="bg-primary text-white whitespace-nowrap text-xs h-8"
                  >
                    Aplicar Selecionados ({selectedCrcs.length})
                  </Button>
                </div>
              )}
            </div>
            <div className="bg-white border rounded-lg shadow-sm overflow-hidden flex-1 flex flex-col">
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                    <TableRow>
                      <TableHead className="w-12">
                        <Checkbox
                          checked={allChecked}
                          onCheckedChange={(c) =>
                            setSelectedCrcs(c ? suggestions.map((s) => s.CRC) : [])
                          }
                        />
                      </TableHead>
                      <TableHead>Contribuinte</TableHead>
                      <TableHead>Dados Originais</TableHead>
                      <TableHead>Correção Sugerida</TableHead>
                      <TableHead className="w-12"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={5} className="h-32 text-center">
                          <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                        </TableCell>
                      </TableRow>
                    ) : suggestions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center p-8 text-muted-foreground">
                          Nenhuma correção sugerida para a página atual.
                        </TableCell>
                      </TableRow>
                    ) : (
                      suggestions.map((s) => (
                        <TableRow key={s.CRC}>
                          <TableCell>
                            <Checkbox
                              checked={selectedCrcs.includes(s.CRC)}
                              onCheckedChange={(c) =>
                                setSelectedCrcs((prev) =>
                                  c ? [...prev, s.CRC] : prev.filter((x) => x !== s.CRC),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell className="font-medium text-xs">
                            {s.Nome || 'Sem nome'}
                            <div className="text-[10px] text-muted-foreground">CRC: {s.CRC}</div>
                          </TableCell>
                          <TableCell className="text-xs text-destructive break-all max-w-[200px]">
                            {s.Telefones && <div>📞 {s.Telefones}</div>}
                            {s.Email && <div>✉️ {s.Email}</div>}
                          </TableCell>
                          <TableCell className="text-xs text-emerald-600 font-bold max-w-[250px] break-words">
                            {s.sugestaoStr}
                          </TableCell>
                          <TableCell>
                            <Button variant="ghost" size="sm" onClick={() => setEditing(s)}>
                              <Pencil className="w-4 h-4 text-slate-500" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
              <div className="p-3 border-t bg-slate-50">
                <GridPaginationSelection
                  selectedCount={selectedCrcs.length}
                  totalCount={totalCount}
                  currentPageCount={suggestions.length}
                  onSelectAll={handleSelectAll}
                  onSelectPage={handleSelectPage}
                  onDeselectAll={handleDeselectAll}
                  onDeselectPage={handleDeselectPage}
                  isPageFullySelected={allChecked}
                  isAllSelected={selectedCrcs.length > 0 && selectedCrcs.length === totalCount}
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
              </div>{' '}
            </div>
          </TabsContent>

          <TabsContent
            value="historico"
            className="flex-1 flex flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
          >
            <div className="bg-white border rounded-lg shadow-sm overflow-hidden flex-1 flex flex-col w-full">
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Ação</TableHead>
                      <TableHead>CRC</TableHead>
                      <TableHead>Detalhes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center p-8 text-muted-foreground">
                          Nenhum registro encontrado.
                        </TableCell>
                      </TableRow>
                    ) : (
                      logs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="text-xs whitespace-nowrap">
                            {new Date(log.created_at).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-xs font-medium">
                            {log.acao === 'correcao_manual'
                              ? 'Correção'
                              : log.acao === 'contato_removido'
                                ? 'Contato Removido'
                                : log.acao}
                          </TableCell>
                          <TableCell className="text-xs">
                            {log.contribuinte_crc || 'Geral'}
                          </TableCell>
                          <TableCell
                            className="text-xs text-muted-foreground max-w-[400px] truncate"
                            title={JSON.stringify(log.detalhes)}
                          >
                            {JSON.stringify(log.detalhes)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      <ContatoEditor
        contribuinte={editing}
        onClose={() => setEditing(null)}
        onSaved={loadData}
        logDeletions
      />
    </div>
  )
}
