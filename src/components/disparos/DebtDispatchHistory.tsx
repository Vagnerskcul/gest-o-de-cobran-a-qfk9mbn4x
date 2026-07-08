import { useState, useMemo } from 'react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ChevronDown, ChevronRight, Eye } from 'lucide-react'
import { cn } from '@/lib/utils'
import { STATUS_STYLES, type CanalDisparo } from '@/lib/disparos-utils'
import { DisparoPayloadDialog } from './DisparoPayloadDialog'

interface DebtDispatchHistoryProps {
  disparos: any[]
  canal: CanalDisparo
}

export function DebtDispatchHistory({ disparos, canal }: DebtDispatchHistoryProps) {
  const [expandedDebit, setExpandedDebit] = useState<number | null>(null)
  const [payloadView, setPayloadView] = useState<any>(null)

  const filteredDisparos = useMemo(() => {
    if (canal === 'Todos') return disparos
    return disparos.filter((d) => {
      const tipoAcao = (d.acoes_carteira as any)?.tipo_acao
      return tipoAcao === canal
    })
  }, [disparos, canal])

  const debitoGroups = useMemo(() => {
    const groups: Record<number, any[]> = {}
    filteredDisparos.forEach((d) => {
      const debId = d.debito_id
      if (debId == null) return
      if (!groups[debId]) groups[debId] = []
      groups[debId].push(d)
    })
    return Object.entries(groups).map(([debId, items]) => ({
      debitoId: Number(debId),
      disparos: items,
      contribuinte: items[0]?.Contribuintes?.Nome || 'N/I',
      cpfCnpj: items[0]?.Contribuintes?.CgcCpf || '---',
      total: items.length,
      ultimoStatus: items[0]?.status || '',
    }))
  }, [filteredDisparos])

  return (
    <div className="bg-white border border-border rounded-lg shadow-sm flex flex-col flex-1 min-h-[400px]">
      <div className="flex-1 overflow-auto">
        <Table>
          <TableHeader className="bg-slate-50 sticky top-0 z-10">
            <TableRow>
              <TableHead className="w-10"></TableHead>
              <TableHead className="w-[100px]">ID Guia</TableHead>
              <TableHead>Contribuinte</TableHead>
              <TableHead>CPF/CNPJ</TableHead>
              <TableHead className="w-[100px]">Disparos</TableHead>
              <TableHead className="w-[120px]">Último Status</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {debitoGroups.length === 0 ? (
              <TableRow>
                <TableCell colSpan={6} className="text-center p-8 text-muted-foreground">
                  Nenhum disparo encontrado para esta carteira.
                </TableCell>
              </TableRow>
            ) : (
              debitoGroups.map((group) => (
                <>
                  <TableRow
                    key={`row-${group.debitoId}`}
                    className="cursor-pointer hover:bg-slate-50"
                    onClick={() =>
                      setExpandedDebit(expandedDebit === group.debitoId ? null : group.debitoId)
                    }
                  >
                    <TableCell>
                      {expandedDebit === group.debitoId ? (
                        <ChevronDown className="w-4 h-4 text-muted-foreground" />
                      ) : (
                        <ChevronRight className="w-4 h-4 text-muted-foreground" />
                      )}
                    </TableCell>
                    <TableCell className="font-mono text-xs">{group.debitoId}</TableCell>
                    <TableCell
                      className="font-medium text-xs truncate max-w-[250px]"
                      title={group.contribuinte}
                    >
                      {group.contribuinte}
                    </TableCell>
                    <TableCell className="text-xs">{group.cpfCnpj}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-[10px]">
                        {group.total}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn(
                          'text-[10px]',
                          STATUS_STYLES[group.ultimoStatus]?.color || '',
                        )}
                      >
                        {group.ultimoStatus}
                      </Badge>
                    </TableCell>
                  </TableRow>
                  {expandedDebit === group.debitoId && (
                    <TableRow key={`expand-${group.debitoId}`} className="bg-slate-50/50">
                      <TableCell colSpan={6} className="p-0">
                        <div className="p-4">
                          <Table>
                            <TableHeader>
                              <TableRow>
                                <TableHead className="text-xs">Data/Hora</TableHead>
                                <TableHead className="text-xs">Telefone</TableHead>
                                <TableHead className="text-xs">Status</TableHead>
                                <TableHead className="text-xs">Detalhes</TableHead>
                                <TableHead className="text-xs w-[80px]">Ver</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {group.disparos.map((d) => (
                                <TableRow key={d.id}>
                                  <TableCell className="text-xs">
                                    {new Date(d.created_at).toLocaleString('pt-BR')}
                                  </TableCell>
                                  <TableCell className="text-xs font-mono">
                                    {d.telefone_destino || '---'}
                                  </TableCell>
                                  <TableCell>
                                    <Badge
                                      variant="outline"
                                      className={cn(
                                        'text-[10px]',
                                        STATUS_STYLES[d.status]?.color || '',
                                      )}
                                    >
                                      {d.status}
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
                                      onClick={() => setPayloadView(d)}
                                      className="h-8 w-8 p-0"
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
              ))
            )}
          </TableBody>
        </Table>
      </div>

      <DisparoPayloadDialog payloadView={payloadView} onClose={() => setPayloadView(null)} />
    </div>
  )
}
