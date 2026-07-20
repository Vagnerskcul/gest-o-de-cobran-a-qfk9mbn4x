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
import { Badge } from '@/components/ui/badge'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { ChevronRight, ChevronDown, Eye, Loader2 } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface DisparosDebtHistoryProps {
  disparos: any[]
  tipoAgrupamento: string
}

const statusBadgeClass = (status: string) => {
  const s = (status || '').toLowerCase()
  if (s === 'processando') return 'bg-blue-50 text-blue-700 border-blue-200 animate-pulse'
  if (s === 'enviado') return 'bg-cyan-50 text-cyan-700 border-cyan-200'
  if (s === 'entregue') return 'bg-emerald-50 text-emerald-700 border-emerald-200'
  if (s === 'lido') return 'bg-violet-50 text-violet-700 border-violet-200'
  if (s === 'resposta' || s === 'replied') return 'bg-indigo-50 text-indigo-700 border-indigo-200'
  if (s === 'erro') return 'bg-red-50 text-red-700 border-red-200'
  if (s === 'invalido') return 'bg-amber-50 text-amber-700 border-amber-200'
  if (s === 'sem_telefone' || s === 'sem_email')
    return 'bg-slate-100 text-slate-700 border-slate-200'
  return 'bg-slate-50 text-slate-700 border-slate-200'
}

export function DisparosDebtHistory({ disparos, tipoAgrupamento }: DisparosDebtHistoryProps) {
  const [expanded, setExpanded] = useState<Set<string>>(new Set())
  const [payloadView, setPayloadView] = useState<any>(null)

  const debits = useMemo(() => {
    const grouped: Record<string, any> = {}

    disparos.forEach((d) => {
      const isContribuinte = tipoAgrupamento === 'contribuinte'
      const keyId = isContribuinte ? d.contribuinte_crc : d.Debitos?.IdGuia || d.debito_id
      const groupKey = isContribuinte ? `crc-${keyId}` : `guia-${keyId}`

      if (!grouped[groupKey]) {
        grouped[groupKey] = {
          groupKey,
          id: keyId,
          contribuinteNome: d.Contribuintes?.Nome || 'N/I',
          cpfCnpj: d.Contribuintes?.CgcCpf || '---',
          disparos: [],
        }
      }

      grouped[groupKey].disparos.push(d)
    })

    return Object.values(grouped).sort((a, b) => b.disparos.length - a.disparos.length)
  }, [disparos, tipoAgrupamento])

  const toggle = (id: string) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (debits.length === 0) {
    return (
      <div className="bg-white border border-border rounded-lg shadow-sm flex items-center justify-center min-h-[300px] w-full text-muted-foreground text-sm">
        Nenhum disparo efetivo encontrado para esta carteira.
      </div>
    )
  }

  const idColumnLabel = tipoAgrupamento === 'contribuinte' ? 'CRC (Contribuinte)' : 'ID Guia'

  return (
    <div className="bg-white border border-border rounded-lg shadow-sm flex flex-col flex-1 min-h-0 w-full overflow-hidden">
      <div className="flex-1 overflow-auto">
        <Table className="w-full">
          <TableHeader className="bg-slate-50 sticky top-0 z-10 w-full">
            <TableRow>
              <TableHead className="w-12"></TableHead>
              <TableHead className="w-[180px]">{idColumnLabel}</TableHead>
              <TableHead>Contribuinte</TableHead>
              <TableHead className="w-[180px]">CPF/CNPJ</TableHead>
              <TableHead className="w-[120px]">Disparos</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {debits.map((deb) => {
              const isOpen = expanded.has(deb.groupKey)
              return (
                <>
                  <TableRow
                    key={deb.groupKey}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => toggle(deb.groupKey)}
                  >
                    <TableCell>
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-sm">{deb.id || '---'}</TableCell>
                    <TableCell
                      className="font-medium text-sm truncate"
                      title={deb.contribuinteNome}
                    >
                      {deb.contribuinteNome}
                    </TableCell>
                    <TableCell className="text-sm">{deb.cpfCnpj}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs">
                        {deb.disparos.length}
                      </Badge>
                    </TableCell>
                  </TableRow>
                  {isOpen && deb.disparos.length > 0 && (
                    <TableRow key={`${deb.groupKey}-detail`} className="bg-slate-50/50">
                      <TableCell colSpan={5} className="p-4">
                        <div className="rounded-md border border-border overflow-hidden bg-white shadow-sm w-full">
                          <Table className="w-full">
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-[160px]">Data/Hora</TableHead>
                                <TableHead className="w-[160px]">Destino</TableHead>
                                <TableHead className="w-[140px]">Status</TableHead>
                                <TableHead>Detalhes</TableHead>
                                <TableHead className="w-[80px]"></TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {deb.disparos.map((d: any) => (
                                <TableRow key={d.id}>
                                  <TableCell className="text-xs">
                                    {format(new Date(d.created_at), 'dd/MM/yyyy HH:mm', {
                                      locale: ptBR,
                                    })}
                                  </TableCell>
                                  <TableCell className="text-xs font-mono">
                                    {d.telefone_destino || '---'}
                                  </TableCell>
                                  <TableCell>
                                    <Badge
                                      variant="outline"
                                      className={`text-xs ${statusBadgeClass(d.status)}`}
                                    >
                                      {d.status === 'Processando' ? (
                                        <span className="flex items-center gap-1">
                                          <Loader2 className="w-3 h-3 animate-spin" /> {d.status}
                                        </span>
                                      ) : (
                                        d.status
                                      )}
                                    </Badge>
                                  </TableCell>
                                  <TableCell
                                    className="text-xs text-muted-foreground truncate max-w-[300px]"
                                    title={d.mensagem_erro || ''}
                                  >
                                    {d.mensagem_erro || 'Sucesso'}
                                  </TableCell>
                                  <TableCell>
                                    <Button
                                      variant="ghost"
                                      size="sm"
                                      className="h-8 w-8 p-0"
                                      onClick={() => setPayloadView(d)}
                                      title="Ver Mensagem"
                                    >
                                      <Eye className="w-4 h-4 text-primary" />
                                    </Button>
                                  </TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                </>
              )
            })}
          </TableBody>
        </Table>
      </div>

      <Dialog open={!!payloadView} onOpenChange={(o) => !o && setPayloadView(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>Conteúdo da Mensagem</DialogTitle>
          </DialogHeader>
          <div className="bg-slate-50 p-4 rounded-md border border-border overflow-auto max-h-[500px]">
            <div className="grid grid-cols-2 gap-2 text-xs mb-4">
              <div>
                <span className="font-semibold">Status:</span> {payloadView?.status}
              </div>
              <div>
                <span className="font-semibold">Destino:</span>{' '}
                {payloadView?.telefone_destino || '---'}
              </div>
              <div>
                <span className="font-semibold">Data:</span>{' '}
                {payloadView &&
                  format(new Date(payloadView.created_at), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
              </div>
            </div>
            {payloadView?.payload_enviado ? (
              <pre className="text-xs font-mono whitespace-pre-wrap">
                {JSON.stringify(payloadView.payload_enviado, null, 2)}
              </pre>
            ) : (
              <p className="text-xs text-muted-foreground italic">Nenhum payload registrado.</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
