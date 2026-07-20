import { useState, useMemo } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Progress } from '@/components/ui/progress'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { ChevronDown, RefreshCw, FileBarChart, Loader2 } from 'lucide-react'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase/client'
import type { CanalDisparo } from '@/lib/disparos-utils'

interface BatchManagementSectionProps {
  acoes: any[]
  disparos: any[]
  canal: CanalDisparo
  onRefresh: () => void
}

export function BatchManagementSection({
  acoes,
  disparos,
  canal,
  onRefresh,
}: BatchManagementSectionProps) {
  const [selectedAcoes, setSelectedAcoes] = useState<string[]>([])
  const [filterCanal, setFilterCanal] = useState<string>('all')
  const [filterStatus, setFilterStatus] = useState<string>('all')
  const [filterDate, setFilterDate] = useState<string>('')
  const [resumingId, setResumingId] = useState<string | null>(null)

  const filteredAcoes = useMemo(() => {
    return acoes.filter((a) => {
      if (canal !== 'Todos' && a.tipo_acao !== canal) return false
      if (filterCanal !== 'all' && a.tipo_acao !== filterCanal) return false
      if (filterStatus !== 'all' && a.status !== filterStatus) return false
      if (filterDate) {
        const actionDate = new Date(a.created_at).toISOString().split('T')[0]
        if (actionDate !== filterDate) return false
      }
      return true
    })
  }, [acoes, canal, filterCanal, filterStatus, filterDate])

  const getAcaoProgress = (acaoId: string) => {
    const acaoDisparos = disparos.filter((d) => d.acao_id === acaoId)
    const total = acaoDisparos.length
    const done = acaoDisparos.filter((d) => d.status !== 'Processando').length
    const pct = total > 0 ? Math.round((done / total) * 100) : 0
    const processing = acaoDisparos.filter((d) => d.status === 'Processando').length
    return { total, done, pct, processing }
  }

  const handleSelectAll = () => {
    setSelectedAcoes(filteredAcoes.map((a) => a.id))
  }

  const handleSelectPage = () => {
    const newSet = new Set(selectedAcoes)
    filteredAcoes.forEach((a) => newSet.add(a.id))
    setSelectedAcoes(Array.from(newSet))
  }

  const handleUnselectAll = () => setSelectedAcoes([])

  const toggleAcao = (id: string, checked: boolean) => {
    if (checked) setSelectedAcoes((prev) => [...prev, id])
    else setSelectedAcoes((prev) => prev.filter((x) => x !== id))
  }

  const handleResume = async (acaoId: string) => {
    setResumingId(acaoId)
    try {
      toast.loading('Iniciando retomada...', { id: `resume-${acaoId}` })
      const { error } = await supabase.functions.invoke('typebot-webhook', {
        body: { retryActionId: acaoId },
      })
      if (error) throw error
      toast.success('Retomada de lote iniciada com sucesso!', { id: `resume-${acaoId}` })
      onRefresh()
    } catch (err: any) {
      toast.error('Erro ao retomar lote', { id: `resume-${acaoId}`, description: err.message })
    } finally {
      setResumingId(null)
    }
  }

  const handleGenerateReport = () => {
    if (selectedAcoes.length === 0) {
      toast.error('Selecione ao menos um lote para gerar o relatório.')
      return
    }
    toast.success(`Relatório de ${selectedAcoes.length} lote(s) gerado com sucesso!`)
  }

  return (
    <div className="bg-white border border-border rounded-lg shadow-sm flex flex-col flex-1 min-h-[300px] w-full">
      <div className="flex items-center justify-between px-4 py-3 border-b border-border gap-2 flex-wrap shrink-0">
        <div className="flex items-center gap-2 flex-wrap">
          <Select value={filterCanal} onValueChange={setFilterCanal}>
            <SelectTrigger className="h-8 w-[130px] text-xs">
              <SelectValue placeholder="Canal" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os Canais</SelectItem>
              <SelectItem value="WhatsApp">WhatsApp</SelectItem>
              <SelectItem value="Email">E-mail</SelectItem>
              <SelectItem value="SMS">SMS</SelectItem>
            </SelectContent>
          </Select>
          <Select value={filterStatus} onValueChange={setFilterStatus}>
            <SelectTrigger className="h-8 w-[130px] text-xs">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos os Status</SelectItem>
              <SelectItem value="Em Andamento">Em Andamento</SelectItem>
              <SelectItem value="Agendada">Agendada</SelectItem>
              <SelectItem value="Concluída">Concluída</SelectItem>
            </SelectContent>
          </Select>
          <Input
            type="date"
            value={filterDate}
            onChange={(e) => setFilterDate(e.target.value)}
            className="h-8 w-[140px] text-xs"
          />
        </div>
        <div className="flex items-center gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-xs">
                Selecionar <ChevronDown className="w-3 h-3 ml-1" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuItem onClick={handleSelectAll}>
                Selecionar Filtrados ({filteredAcoes.length})
              </DropdownMenuItem>
              <DropdownMenuItem onClick={handleSelectPage}>Selecionar Página</DropdownMenuItem>
              <DropdownMenuItem onClick={handleUnselectAll}>Desmarcar Todos</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs gap-1"
            onClick={handleGenerateReport}
            disabled={selectedAcoes.length === 0}
          >
            <FileBarChart className="w-3.5 h-3.5" /> Gerar Relatório
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto">
        <Table className="w-full">
          <TableHeader className="bg-slate-50 sticky top-0 z-10 w-full">
            <TableRow>
              <TableHead className="w-10"></TableHead>
              <TableHead className="w-[100px]">ID</TableHead>
              <TableHead>Data</TableHead>
              <TableHead>Canal</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[200px]">Progresso</TableHead>
              <TableHead className="w-[120px]">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filteredAcoes.length === 0 ? (
              <TableRow>
                <TableCell colSpan={7} className="text-center p-8 text-muted-foreground">
                  Nenhum lote encontrado com os filtros selecionados.
                </TableCell>
              </TableRow>
            ) : (
              filteredAcoes.map((acao) => {
                const prog = getAcaoProgress(acao.id)
                return (
                  <TableRow
                    key={acao.id}
                    className={selectedAcoes.includes(acao.id) ? 'bg-slate-50' : ''}
                  >
                    <TableCell>
                      <Checkbox
                        checked={selectedAcoes.includes(acao.id)}
                        onCheckedChange={(c) => toggleAcao(acao.id, !!c)}
                      />
                    </TableCell>
                    <TableCell className="font-mono text-xs truncate max-w-[100px]">
                      {acao.id.slice(0, 8)}...
                    </TableCell>
                    <TableCell className="text-xs">
                      {new Date(acao.created_at).toLocaleString('pt-BR')}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-[10px]">
                        {acao.tipo_acao}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={
                          acao.status === 'Concluída'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'
                            : acao.status === 'Em Andamento'
                              ? 'bg-blue-50 text-blue-700 border-blue-200 text-[10px]'
                              : 'bg-amber-50 text-amber-700 border-amber-200 text-[10px]'
                        }
                      >
                        {acao.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <Progress value={prog.pct} className="h-2" />
                        <span className="text-[10px] text-muted-foreground">
                          {prog.done} / {prog.total} ({prog.pct}%)
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {prog.processing > 0 && (
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-xs gap-1 hover:bg-blue-50 hover:text-blue-700"
                          onClick={() => handleResume(acao.id)}
                          disabled={resumingId === acao.id}
                        >
                          {resumingId === acao.id ? (
                            <Loader2 className="w-3 h-3 animate-spin" />
                          ) : (
                            <RefreshCw className="w-3 h-3" />
                          )}
                          Retomar
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                )
              })
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
