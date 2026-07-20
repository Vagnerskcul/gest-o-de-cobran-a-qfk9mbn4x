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

  // Assume tipoAgrupamento is provided or default to 'guia' if not available in this context
  const debitoGroups = useMemo(() => {
    const groups: Record<string, any> = {}

    // Attempt to deduplicate for effective messages
    const seen = new Set<string>()
    const uniqueDisparos = filteredDisparos.filter((d) => {
      if (d.meta_message_id) {
        if (seen.has(d.meta_message_id)) return false
        seen.add(d.meta_message_id)
        return true
      }
      // fallback
      const keyId = d.debito_id || d.contribuinte_crc
      const key = `${d.acao_id}-${d.telefone_destino || 'sem-tel'}-${keyId}-${d.status}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })

    uniqueDisparos.forEach((d) => {
      // Determine key - if contribuinte_crc is the only valid aggregator or fallback to IdGuia
      // Here we don't have carteira context easily, let's use IdGuia if available, else debito_id
      const keyId = d.Debitos?.IdGuia || d.debito_id
      if (keyId == null) return
      const groupKey = `guia-${keyId}`

      if (!groups[groupKey]) {
        groups[groupKey] = {
          debitoId: keyId,
          disparos: [],
          contribuinte: d.Contribuintes?.Nome || 'N/I',
          cpfCnpj: d.Contribuintes?.CgcCpf || '---',
        }
      }
      groups[groupKey].disparos.push(d)
    })

    return Object.values(groups).map((group) => ({
      ...group,
      total: group.disparos.length,
      ultimoStatus: group.disparos[0]?.status || '',
    }))
  }, [filteredDisparos])

  return (
    <div className="bg-white border border-border rounded-lg shadow-sm flex flex-col flex-1 min-h-[400px] w-full">
      <div className="flex-1 overflow-auto">
        <Table className="w-full">
          <TableHeader className="bg-slate-50 sticky top-0 z-10 w-full">
            <TableRow>
              <TableHead className="w-12"></TableHead>
              <TableHead className="w-[180px]">ID Guia</TableHead>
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
                    <TableCell className="font-mono text-sm">{group.debitoId}</TableCell>
                    <TableCell className="font-medium text-sm truncate" title={group.contribuinte}>
                      {group.contribuinte}
                    </TableCell>
                    <TableCell className="text-sm">{group.cpfCnpj}</TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="text-xs">
                        {group.total}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant="outline"
                        className={cn('text-xs', STATUS_STYLES[group.ultimoStatus]?.color || '')}
                      >
                        {group.ultimoStatus}
                      </Badge>
                    </TableCell>
                  </TableRow>
                  {expandedDebit === group.debitoId && (
                    <TableRow key={`expand-${group.debitoId}`} className="bg-slate-50/50">
                      <TableCell colSpan={6} className="p-4">
                        <div className="rounded-md border border-border overflow-hidden bg-white shadow-sm w-full">
                          <Table className="w-full">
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
