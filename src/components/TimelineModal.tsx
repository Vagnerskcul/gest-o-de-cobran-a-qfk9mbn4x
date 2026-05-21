import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { Loader2, CheckCircle2, Clock, AlertTriangle, CalendarDays } from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface TimelineModalProps {
  debitoId: number | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

type TimelineEvent = {
  id: string
  title: string
  date: Date
  status: 'Completed' | 'Pending' | 'Failed'
  description?: string
}

export function TimelineModal({ debitoId, open, onOpenChange }: TimelineModalProps) {
  const [loading, setLoading] = useState(false)
  const [events, setEvents] = useState<TimelineEvent[]>([])

  useEffect(() => {
    if (!open || !debitoId) return
    loadTimeline()
  }, [open, debitoId])

  const loadTimeline = async () => {
    setLoading(true)
    try {
      const fetchedEvents: TimelineEvent[] = []

      const { data: ocorrencias } = await supabase
        .from('ocorrencias_debito' as any)
        .select('*')
        .eq('debito_id', debitoId)

      if (ocorrencias) {
        ocorrencias.forEach((o: any) => {
          fetchedEvents.push({
            id: o.id,
            title: o.etapa,
            date: new Date(o.created_at),
            status: 'Completed',
            description: o.descricao,
          })
        })
      }

      const { data: acaoDebs } = await supabase
        .from('acao_debitos' as any)
        .select('*, acoes_carteira(id, tipo_acao, status, data_agendada)')
        .eq('debito_id', debitoId)

      if (acaoDebs) {
        acaoDebs.forEach((ad: any) => {
          const acao = ad.acoes_carteira
          if (acao && acao.status === 'Agendada') {
            fetchedEvents.push({
              id: acao.id,
              title: `Agendado: ${acao.tipo_acao}`,
              date: new Date(acao.data_agendada || new Date()),
              status: 'Pending',
              description: 'Ação programada na carteira.',
            })
          }
        })
      }

      const { data: disparos } = await supabase
        .from('disparos_meta' as any)
        .select('id, status, created_at, mensagem_erro, acoes_carteira(tipo_acao)')
        .eq('debito_id', debitoId)

      if (disparos) {
        disparos.forEach((d: any) => {
          const isFailed =
            d.status === 'Erro' || d.status === 'Invalido' || d.status === 'Sem_Telefone'
          const isPending = d.status === 'Processando'
          const title = `Disparo ${(d.acoes_carteira as any)?.tipo_acao || 'Mensagem'}`

          fetchedEvents.push({
            id: d.id,
            title,
            date: new Date(d.created_at),
            status: isFailed ? 'Failed' : isPending ? 'Pending' : 'Completed',
            description: d.mensagem_erro ? `Erro: ${d.mensagem_erro}` : `Status: ${d.status}`,
          })
        })
      }

      fetchedEvents.sort((a, b) => a.date.getTime() - b.date.getTime())
      setEvents(fetchedEvents)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl w-[90vw] overflow-hidden flex flex-col max-h-[90vh]">
        <DialogHeader>
          <DialogTitle>Régua de Cobrança (Timeline)</DialogTitle>
          <DialogDescription>Histórico e ações futuras para o débito {debitoId}</DialogDescription>
        </DialogHeader>

        <div className="py-8 overflow-x-auto flex-1 custom-scrollbar">
          {loading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : events.length === 0 ? (
            <div className="text-center text-muted-foreground py-8">
              Nenhuma ação registrada ou agendada para este débito.
            </div>
          ) : (
            <div className="flex items-start min-w-max px-8 pb-4">
              {events.map((event, i) => (
                <div
                  key={event.id}
                  className="flex flex-col items-center relative w-48 shrink-0 group"
                >
                  {i < events.length - 1 && (
                    <div
                      className={`absolute top-4 left-[50%] w-full h-1 ${
                        event.status === 'Completed' ? 'bg-emerald-500' : 'bg-slate-200'
                      }`}
                    />
                  )}

                  <div
                    className={`w-9 h-9 rounded-full flex items-center justify-center z-10 border-4 border-white shadow-sm transition-transform group-hover:scale-110 ${
                      event.status === 'Completed'
                        ? 'bg-emerald-500 text-white'
                        : event.status === 'Failed'
                          ? 'bg-destructive text-white'
                          : 'bg-slate-200 text-slate-500'
                    }`}
                  >
                    {event.status === 'Completed' ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : event.status === 'Failed' ? (
                      <AlertTriangle className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                  </div>

                  <div className="mt-4 text-center px-2">
                    <p className="font-semibold text-sm text-foreground mb-1">{event.title}</p>
                    <p className="text-[10px] text-muted-foreground flex items-center justify-center gap-1">
                      <CalendarDays className="w-3 h-3" />
                      {format(event.date, 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                    </p>
                    {event.description && (
                      <p
                        className="text-xs text-muted-foreground mt-2 line-clamp-3 leading-snug"
                        title={event.description}
                      >
                        {event.description}
                      </p>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
