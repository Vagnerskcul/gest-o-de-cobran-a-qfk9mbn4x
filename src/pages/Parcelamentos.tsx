import { useEffect, useState, useMemo, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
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
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Loader2, Plus, Settings2, Search, Calendar, FileText } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { toast } from 'sonner'
import {
  fetchParcelamentos,
  createParcelamento,
  type ParcelamentoWithStats,
} from '@/services/parcelamentos'
import { ParcelamentoDetailsSheet } from '@/components/ParcelamentoDetailsSheet'
import { ParcelamentoRulesDialog } from '@/components/ParcelamentoRulesDialog'
import { formatCurrency, cn } from '@/lib/utils'

const STATUS_COLORS: Record<string, string> = {
  'Em Dia': 'bg-emerald-50 text-emerald-700 border-emerald-200',
  Atrasado: 'bg-red-50 text-red-700 border-red-200',
  Revogado: 'bg-amber-50 text-amber-700 border-amber-200',
  Quitado: 'bg-blue-50 text-blue-700 border-blue-200',
}

export default function Parcelamentos() {
  const [parcelamentos, setParcelamentos] = useState<ParcelamentoWithStats[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('all')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [rulesOpen, setRulesOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [carteiras, setCarteiras] = useState<{ id: string; nome: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [form, setForm] = useState({
    carteira_id: '',
    contribuinte_crc: '',
    contribuinte_nome: '',
    valor_total: '',
    numero_parcelas: '',
  })

  // Pagination state
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const totalPages = Math.max(1, Math.ceil(parcelamentos.length / pageSize))
  const paginatedParcelamentos = useMemo(() => {
    const start = (page - 1) * pageSize
    return parcelamentos.slice(start, start + pageSize)
  }, [parcelamentos, page, pageSize])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const data = await fetchParcelamentos(search, statusFilter)
      setParcelamentos(data)
    } catch {
      toast.error('Erro ao carregar parcelamentos.')
    } finally {
      setLoading(false)
    }
  }, [search, statusFilter])

  useEffect(() => {
    const t = setTimeout(() => load(), 300)
    return () => clearTimeout(t)
  }, [load])

  useEffect(() => {
    supabase
      .from('carteiras')
      .select('id, nome')
      .order('created_at', { ascending: false })
      .then(({ data }) => setCarteiras(data || []))
  }, [])

  const stats = useMemo(
    () => ({
      emDia: parcelamentos.filter((p) => p.computed_status === 'Em Dia').length,
      atrasados: parcelamentos.filter((p) => p.computed_status === 'Atrasado').length,
      revogados: parcelamentos.filter((p) => p.computed_status === 'Revogado').length,
      quitados: parcelamentos.filter((p) => p.computed_status === 'Quitado').length,
    }),
    [parcelamentos],
  )

  const handleCreate = async () => {
    if (!form.contribuinte_crc || !form.valor_total || !form.numero_parcelas) {
      toast.error('Informe o CRC/Cadastro do contribuinte, valor total e parcelas.')
      return
    }
    setSaving(true)
    try {
      await createParcelamento({
        carteira_id: form.carteira_id || null,
        contribuinte_crc: Number(form.contribuinte_crc),
        contribuinte_nome: form.contribuinte_nome || `Contribuinte CRC #${form.contribuinte_crc}`,
        valor_total: Number(form.valor_total),
        numero_parcelas: Number(form.numero_parcelas),
      })
      toast.success('Parcelamento registrado com sucesso!')
      setFormOpen(false)
      setForm({
        carteira_id: '',
        contribuinte_crc: '',
        contribuinte_nome: '',
        valor_total: '',
        numero_parcelas: '',
      })
      load()
    } catch (err: any) {
      toast.error('Erro ao criar parcelamento', { description: err.message })
    } finally {
      setSaving(false)
    }
  }

  const cards = [
    { label: 'Em Dia', value: stats.emDia, color: 'text-emerald-600', ring: 'ring-emerald-500' },
    { label: 'Atrasados', value: stats.atrasados, color: 'text-red-600', ring: 'ring-red-500' },
    { label: 'Revogados', value: stats.revogados, color: 'text-amber-600', ring: 'ring-amber-500' },
    { label: 'Quitados', value: stats.quitados, color: 'text-blue-600', ring: 'ring-blue-500' },
  ]

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full overflow-y-auto">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            Parcelamentos
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Gerencie contratos de parcelamento e acompanhe o status das parcelas.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setRulesOpen(true)}>
            <Settings2 className="w-4 h-4 mr-2" /> Configurar Régua
          </Button>
          <Button onClick={() => setFormOpen(true)}>
            <Plus className="w-4 h-4 mr-2" /> Novo Parcelamento
          </Button>
        </div>
      </div>

      <div className="p-6 flex-1 flex flex-col min-h-0">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6 shrink-0">
          {cards.map((card) => (
            <div
              key={card.label}
              className={cn(
                'bg-white p-4 rounded-lg border border-border shadow-sm cursor-pointer transition-all hover:ring-2',
                card.ring,
              )}
              onClick={() =>
                setStatusFilter(
                  card.label === 'Em Dia'
                    ? 'Em Dia'
                    : card.label === 'Atrasados'
                      ? 'Atrasado'
                      : card.label === 'Revogados'
                        ? 'Revogado'
                        : 'Quitado',
                )
              }
            >
              <span className={cn('text-xs uppercase font-semibold', card.color)}>
                {card.label}
              </span>
              <div className="text-3xl font-bold text-slate-800 mt-1">{card.value}</div>
            </div>
          ))}
        </div>

        <div className="flex items-center gap-2 mb-4 shrink-0">
          <div className="relative flex-1 max-w-sm">
            <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
            <Input
              placeholder="Buscar por contribuinte..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9"
            />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-[160px]">
              <SelectValue placeholder="Status" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">Todos</SelectItem>
              <SelectItem value="Em Dia">Em Dia</SelectItem>
              <SelectItem value="Atrasado">Atrasado</SelectItem>
              <SelectItem value="Revogado">Revogado</SelectItem>
              <SelectItem value="Quitado">Quitado</SelectItem>
            </SelectContent>
          </Select>
        </div>

        <div className="space-y-3 flex-1 flex flex-col min-h-0">
          <GridPaginationSelection
            totalCount={parcelamentos.length}
            currentPageCount={paginatedParcelamentos.length}
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageChange={(p) => setPage(p)}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setPage(1)
            }}
            pageSizeOptions={[10, 20, 50, 100]}
            itemName="parcelamentos"
            showSelectionButtons={false}
            disabled={loading}
          />

          <div className="bg-white border border-border rounded-lg shadow-sm flex-1 min-h-0 overflow-auto">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead className="w-[120px]">Valor Total</TableHead>
                  <TableHead className="w-[80px]">Parcelas</TableHead>
                  <TableHead className="w-[100px]">Status</TableHead>
                  <TableHead className="w-[120px]">Data Contrato</TableHead>
                  <TableHead className="w-[100px]">Pago/Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8">
                      <Loader2 className="w-5 h-5 animate-spin text-primary inline" />
                    </TableCell>
                  </TableRow>
                ) : paginatedParcelamentos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-center py-8 text-muted-foreground">
                      Nenhum parcelamento encontrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedParcelamentos.map((p) => (
                    <TableRow
                      key={p.id}
                      className="cursor-pointer hover:bg-slate-50"
                      onClick={() => setSelectedId(p.id)}
                    >
                      <TableCell className="font-medium">{p.contribuinte_nome || 'N/I'}</TableCell>
                      <TableCell>{formatCurrency(p.valor_total)}</TableCell>
                      <TableCell>{p.numero_parcelas}</TableCell>
                      <TableCell>
                        <Badge
                          variant="outline"
                          className={cn('text-xs', STATUS_COLORS[p.computed_status])}
                        >
                          {p.computed_status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">
                        {format(new Date(p.data_contrato), 'dd/MM/yyyy', { locale: ptBR })}
                      </TableCell>
                      <TableCell className="text-xs">
                        {p.paid_portions}/{p.total_portions}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          <GridPaginationSelection
            totalCount={parcelamentos.length}
            currentPageCount={paginatedParcelamentos.length}
            currentPage={page}
            totalPages={totalPages}
            pageSize={pageSize}
            onPageChange={(p) => setPage(p)}
            onPageSizeChange={(sz) => {
              setPageSize(sz)
              setPage(1)
            }}
            pageSizeOptions={[10, 20, 50, 100]}
            itemName="parcelamentos"
            showSelectionButtons={false}
            disabled={loading}
          />
        </div>
      </div>

      <ParcelamentoDetailsSheet
        parcelamentoId={selectedId}
        open={!!selectedId}
        onOpenChange={(o) => !o && setSelectedId(null)}
      />

      <ParcelamentoRulesDialog open={rulesOpen} onOpenChange={setRulesOpen} />

      <Dialog open={formOpen} onOpenChange={setFormOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <DialogTitle>Novo Parcelamento</DialogTitle>
            <DialogDescription>
              Registre um acordo de parcelamento associado ao contribuinte/cadastro.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Carteira (Opcional)</Label>
              <Select
                value={form.carteira_id || 'none'}
                onValueChange={(v) => setForm({ ...form, carteira_id: v === 'none' ? '' : v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione (opcional)..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Nenhuma (Cadastro Geral)</SelectItem>
                  {carteiras.map((c) => (
                    <SelectItem key={c.id} value={c.id}>
                      {c.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>CRC / Código do Contribuinte</Label>
              <Input
                placeholder="Ex: 12345"
                value={form.contribuinte_crc}
                onChange={(e) => setForm({ ...form, contribuinte_crc: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Nome do Contribuinte</Label>
              <Input
                placeholder="Ex: João da Silva"
                value={form.contribuinte_nome}
                onChange={(e) => setForm({ ...form, contribuinte_nome: e.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-2">
                <Label>Valor Total</Label>
                <Input
                  type="number"
                  placeholder="5000.00"
                  value={form.valor_total}
                  onChange={(e) => setForm({ ...form, valor_total: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Nº de Parcelas</Label>
                <Input
                  type="number"
                  placeholder="10"
                  value={form.numero_parcelas}
                  onChange={(e) => setForm({ ...form, numero_parcelas: e.target.value })}
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setFormOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreate} disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Criar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
