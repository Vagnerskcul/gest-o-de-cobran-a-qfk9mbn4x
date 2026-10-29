import { useState, useEffect } from 'react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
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
import { Loader2, Link2, Send, Calendar, DollarSign, User } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { toast } from 'sonner'
import { fetchParcelamentoDetails, type ParcelamentoPortion } from '@/services/parcelamentos'
import { ParcelamentoCobrancaModal } from './ParcelamentoCobrancaModal'
import { formatCurrency } from '@/lib/utils'

interface ParcelamentoDetailsSheetProps {
  parcelamentoId: string | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function ParcelamentoDetailsSheet({
  parcelamentoId,
  open,
  onOpenChange,
}: ParcelamentoDetailsSheetProps) {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<any>(null)
  const [selectedPortions, setSelectedPortions] = useState<number[]>([])
  const [cobrancaOpen, setCobrancaOpen] = useState(false)

  useEffect(() => {
    if (open && parcelamentoId) {
      loadDetails()
      setSelectedPortions([])
    } else {
      setData(null)
    }
  }, [open, parcelamentoId])

  const loadDetails = async () => {
    setLoading(true)
    try {
      const result = await fetchParcelamentoDetails(parcelamentoId!)
      setData(result)
    } catch {
      toast.error('Erro ao carregar detalhes.')
    } finally {
      setLoading(false)
    }
  }

  const togglePortion = (id: number, checked: boolean) => {
    setSelectedPortions((prev) => (checked ? [...prev, id] : prev.filter((x) => x !== id)))
  }

  const portions: ParcelamentoPortion[] = data?.portions || []

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-2xl overflow-y-auto">
        <SheetHeader className="mb-4">
          <SheetTitle>Detalhes do Parcelamento</SheetTitle>
          <SheetDescription>
            Contrato de parcelamento municipal gerenciado pelo sistema tributário.
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="flex justify-center p-8">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : data ? (
          <div className="space-y-4">
            <div className="bg-slate-50 p-4 rounded-lg border border-border grid grid-cols-2 gap-3 text-sm">
              <div>
                <p className="text-muted-foreground text-xs flex items-center gap-1">
                  <User className="w-3 h-3" /> Contribuinte
                </p>
                <p className="font-medium">{data.contribuinte_nome || 'N/I'}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs flex items-center gap-1">
                  <DollarSign className="w-3 h-3" /> Valor Total
                </p>
                <p className="font-medium">{formatCurrency(data.valor_total)}</p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs flex items-center gap-1">
                  <Calendar className="w-3 h-3" /> Data do Contrato
                </p>
                <p className="font-medium">
                  {data.data_contrato
                    ? format(new Date(data.data_contrato), 'dd/MM/yyyy', { locale: ptBR })
                    : 'N/I'}
                </p>
              </div>
              <div>
                <p className="text-muted-foreground text-xs">Status do Acordo</p>
                <Badge
                  variant="outline"
                  className={
                    data.status === 'Em Dia'
                      ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                      : data.status === 'Atrasado'
                        ? 'bg-red-50 text-red-700 border-red-200'
                        : data.status === 'Quitado'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-amber-50 text-amber-700 border-amber-200'
                  }
                >
                  {data.status}
                </Badge>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-slate-800">
                Parcelas do Acordo ({portions.length})
              </h3>
              <div className="flex gap-2">
                {selectedPortions.length > 0 && (
                  <Button
                    size="sm"
                    onClick={() => setCobrancaOpen(true)}
                    className="h-8 text-xs bg-primary"
                  >
                    <Send className="w-3.5 h-3.5 mr-1" /> Cobrança ({selectedPortions.length})
                  </Button>
                )}
              </div>
            </div>

            <div className="border border-border rounded-lg overflow-auto max-h-[400px]">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0">
                  <TableRow>
                    <TableHead className="w-8"></TableHead>
                    <TableHead className="w-[60px]">Parcela</TableHead>
                    <TableHead>Vencimento</TableHead>
                    <TableHead>Valor</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {portions.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={5} className="text-center text-muted-foreground py-4">
                        Nenhuma parcela registrada.
                      </TableCell>
                    </TableRow>
                  ) : (
                    portions.map((p, i) => (
                      <TableRow key={p.IdParcela}>
                        <TableCell>
                          <Checkbox
                            disabled={p.is_paid}
                            checked={selectedPortions.includes(p.IdParcela)}
                            onCheckedChange={(c) => togglePortion(p.IdParcela, !!c)}
                          />
                        </TableCell>
                        <TableCell className="font-mono text-xs">{i + 1}</TableCell>
                        <TableCell className="text-xs">
                          {p.Vencto
                            ? format(new Date(p.Vencto), 'dd/MM/yyyy', { locale: ptBR })
                            : 'N/I'}
                        </TableCell>
                        <TableCell className="text-xs">
                          {formatCurrency(p.VlrParcela || 0)}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              p.is_paid
                                ? 'bg-emerald-50 text-emerald-700 border-emerald-200 text-[10px]'
                                : 'bg-amber-50 text-amber-700 border-amber-200 text-[10px]'
                            }
                          >
                            {p.is_paid ? 'Pago' : 'Em Aberto'}
                          </Badge>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        ) : (
          <p>Parcelamento não encontrado.</p>
        )}
      </SheetContent>

      <ParcelamentoCobrancaModal
        open={cobrancaOpen}
        onOpenChange={setCobrancaOpen}
        parcelaIds={selectedPortions}
        carteiraId={data?.carteira_id || ''}
        contribuinteNome={data?.contribuinte_nome || ''}
      />
    </Sheet>
  )
}
