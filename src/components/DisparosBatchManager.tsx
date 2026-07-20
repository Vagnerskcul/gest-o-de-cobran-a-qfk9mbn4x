import { useState, useMemo } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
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
import { ChevronDown, FileBarChart, RefreshCw, Filter, Eye } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { toast } from 'sonner'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { cn } from '@/lib/utils'

interface DisparosBatchManagerProps {
  acoes: any[]
  disparos: any[]
  carteiraId: string
  onRefresh: () => void
  onSelectBatch?: (batch: any) => void
}

export function DisparosBatchManager({
  acoes,
  disparos,
  onRefresh,
  onSelectBatch,
}: DisparosBatchManagerProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [statusFilter, setStatusFilter] = useState('all')
  const [dateFilter, setDateFilter] = useState('')

  const filtered = useMemo(
    () =>
      acoes.filter((a) => {
        if (statusFilter !== 'all' && a.status !== statusFilter) return false
        if (dateFilter && format(new Date(a.created_at), 'yyyy-MM-dd') !== dateFilter) return false
        return true
      }),
    [acoes, statusFilter, dateFilter],
  )

  const getProgress = (acaoId: string) => {
    const ds = disparos.filter((d) => d.acao_id === acaoId)
    const total = ds.length
    const done = ds.filter((d) => d.status !== 'Processando').length
    return { total, done, pct: total > 0 ? Math.round((done / total) * 100) : 0 }
  }

  const toggleOne = (id: string, checked: boolean) =>
    setSelectedIds((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)))

  const handleResume = async (acaoId: string) => {
    try {
      toast.loading('Iniciando retomada...', { id: `resume-${acaoId}` })
      const { error } = await supabase.functions.invoke('typebot-webhook', {
        body: { retryActionId: acaoId },
      })
      if (error) throw error
      toast.success('Retomada iniciada!', { id: `resume-${acaoId}` })
      onRefresh()
    } catch (err: any) {
      toast.error('Erro ao retomar lote', { id: `resume-${acaoId}`, description: err.message })
    }
  }

  const handleGenerateReport = () => {
    const target =
      selectedIds.length > 0 ? filtered.filter((a) => selectedIds.includes(a.id)) : filtered
    if (!target.length) return toast.error('Nenhum lote para exportar.')
    const headers = ['ID', 'Data', 'Canal', 'Status', 'Total', 'Concluidos', 'Progresso']
    const rows = target.map((a) => {
      const p = getProgress(a.id)
      return [
        a.id,
        format(new Date(a.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR }),
        a.tipo_acao,
        a.status,
        p.total,
        p.done,
        `${p.pct}%`,
      ]
    })
    const csv = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `relatorio_lotes_${Date.now()}.csv`
    link.click()
    URL.revokeObjectURL(url)
    toast.success('Relatório CSV gerado!')
  }

  return (
    <div className="bg-white border border-border rounded-lg shadow-sm flex flex-col flex-1 min-h-0 w-full">
      <div className="flex items-center gap-2 p-3 border-b border-border flex-wrap">
        <Filter className="w-4 h-4 text-muted-foreground" />
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-[140px] h-8 text-xs">
            <SelectValue placeholder="Status" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos Status</SelectItem>
            <SelectItem value="Em Andamento">Em Andamento</SelectItem>
            <SelectItem value="Agendada">Agendada</SelectItem>
            <SelectItem value="Concluída">Concluída</SelectItem>
          </SelectContent>
        </Select>
        <input
          type="date"
          value={dateFilter}
          onChange={(e) => setDateFilter(e.target.value)}
          className="h-8 text-xs border border-border rounded-md px-2"
        />
        <div className="ml-auto flex gap-2">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" className="h-8 text-xs">
                Selecionar <ChevronDown className="w-3 h-3 ml-1" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onClick={() => setSelectedIds(filtered.map((a) => a.id))}>
                Selecionar Filtrados ({filtered.length})
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSelectedIds(acoes.map((a) => a.id))}>
                Selecionar Todos ({acoes.length})
              </DropdownMenuItem>
              <DropdownMenuItem onClick={() => setSelectedIds([])}>
                Desmarcar Todos
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Button
            variant="outline"
            size="sm"
            className="h-8 text-xs"
            onClick={handleGenerateReport}
          >
            <FileBarChart className="w-3.5 h-3.5 mr-1" /> Gerar Relatório
          </Button>
        </div>
      </div>
      <div className="flex-1 overflow-auto">
        <Table className="w-full">
          <TableHeader className="bg-slate-50 sticky top-0 z-10 w-full">
            <TableRow>
              <TableHead className="w-10"></TableHead>
              <TableHead className="w-[150px]">Data</TableHead>
              <TableHead className="w-[100px]">Canal</TableHead>
              <TableHead className="w-[100px]">Status</TableHead>
              <TableHead>Progresso</TableHead>
              <TableHead className="w-[120px]">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {filtered.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                  Nenhum lote encontrado.
                </TableCell>
              </TableRow>
            ) : (
              filtered.map((a) => {
                const p = getProgress(a.id)
                return (
                  <TableRow
                    key={a.id}
                    className={cn('hover:bg-slate-50', selectedIds.includes(a.id) && 'bg-slate-50')}
                  >
                    <TableCell>
                      <Checkbox
                        checked={selectedIds.includes(a.id)}
                        onCheckedChange={(c) => toggleOne(a.id, !!c)}
                      />
                    </TableCell>
                    <TableCell className="text-xs">
                      {format(new Date(a.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline" className="text-xs">
                        {a.tipo_acao}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-xs',
                          a.status === 'Concluída'
                            ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                            : a.status === 'Agendada'
                              ? 'bg-amber-50 text-amber-700 border-amber-200'
                              : 'bg-blue-50 text-blue-700 border-blue-200',
                        )}
                      >
                        {a.status}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-2">
                        <Progress value={p.pct} className="h-2 flex-1" />
                        <span className="text-xs text-muted-foreground whitespace-nowrap">
                          {p.done}/{p.total} ({p.pct}%)
                        </span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center gap-1">
                        {onSelectBatch && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => onSelectBatch(a)}
                            title="Ver Detalhes"
                          >
                            <Eye className="w-3.5 h-3.5 text-primary" />
                          </Button>
                        )}
                        {p.total > p.done && (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 w-8 p-0"
                            onClick={() => handleResume(a.id)}
                            title="Retomar"
                          >
                            <RefreshCw className="w-3.5 h-3.5 text-primary" />
                          </Button>
                        )}
                      </div>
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
