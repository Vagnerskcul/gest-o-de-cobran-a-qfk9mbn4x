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
  acaoDebitos: any[]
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

export function DisparosDebtHistory({ disparos, acaoDebitos }: DisparosDebtHistoryProps) {
  const [expanded, setExpanded] = useState<Set<number>>(new Set())
  const [payloadView, setPayloadView] = useState<any>(null)

  const debits = useMemo(() => {
    const debitoIds = new Set(acaoDebitos.map((ad) => ad.debito_id))
    const grouped: Record<number, any[]> = {}
    disparos.forEach((d) => {
      if (d.debito_id) {
        if (!grouped[d.debito_id]) grouped[d.debito_id] = []
        grouped[d.debito_id].push(d)
        debitoIds.add(d.debito_id)
      }
    })
    return Array.from(debitoIds).map((id) => ({
      debitoId: id,
      disparos: grouped[id] || [],
      contribuinteNome: grouped[id]?.[0]?.Contribuintes?.Nome || 'N/I',
      cpfCnpj: grouped[id]?.[0]?.Contribuintes?.CgcCpf || '---',
    }))
  }, [disparos, acaoDebitos])

  const toggle = (id: number) => {
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  if (debits.length === 0) {
    return (
      <div className="bg-white border border-border rounded-lg shadow-sm flex items-center justify-center min-h-[300px] text-muted-foreground text-sm">
        Nenhum débito com disparos encontrado.
      </div>
    )
  }

  return (
    <div className="bg-white border border-border rounded-lg shadow-sm flex flex-col flex-1 min-h-0 overflow-auto">
      <div className="flex-1 overflow-auto">
        <Table>
          <TableHeader className="bg-slate-50 sticky top-0 z-10">
            <TableRow>
              <TableHead className="w-10"></TableHead>
              <TableHead className="w-[100px]">ID Guia</TableHead>
              <TableHead>Contribuinte</TableHead>
              <TableHead className="w-[120px]">CPF/CNPJ</TableHead>
              <TableHead className="w-[80px]">Disparos</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {debits.map((deb) => {
              const isOpen = expanded.has(deb.debitoId)
              return (
                <>
                  <TableRow
                    key={deb.debitoId}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() => toggle(deb.debitoId)}
                  >
                    <TableCell>
                      {isOpen ? (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-sm">{deb.debitoId}</TableCell>
                    <TableCell
                      className="font-medium text-sm max-w-[250px] truncate"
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
                    <TableRow key={`${deb.debitoId}-detail`} className="bg-slate-50/50">
                      <TableCell colSpan={5} className="p-4">
                        <div className="rounded-md border border-border overflow-hidden">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="w-[140px]">Data/Hora</TableHead>
                                <TableHead className="w-[100px]">Destino</TableHead>
                                <TableHead className="w-[100px]">Status</TableHead>
                                <TableHead>Detalhes</TableHead>
                                <TableHead className="w-[60px]"></TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {deb.disparos.map((d) => (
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
                                    className="text-xs text-muted-foreground max-w-xs truncate"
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
                  {isOpen && deb.disparos.length === 0 && (
                    <TableRow key={`${deb.debitoId}-empty`} className="bg-slate-50/50">
                      <TableCell
                        colSpan={5}
                        className="p-4 text-center text-xs text-muted-foreground italic"
                      >
                        Aguardando processamento dos disparos para este débito.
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
