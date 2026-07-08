import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Badge } from '@/components/ui/badge'
import { Loader2, MessageSquare, Mail, Phone, FileText, User } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

interface TimelineModalProps {
  debitoId: number | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

interface TimelineEntry {
  id: string
  data: string
  canal: string
  status: string
  descricao: string
  tipo: 'sistema' | 'manual'
}

export function TimelineModal({ debitoId, open, onOpenChange }: TimelineModalProps) {
  const [loading, setLoading] = useState(false)
  const [entries, setEntries] = useState<TimelineEntry[]>([])

  useEffect(() => {
    if (!open || !debitoId) return
    const load = async () => {
      setLoading(true)
      const [{ data: ocs }, { data: disp }] = await Promise.all([
        supabase
          .from('ocorrencias_debito')
          .select('*')
          .eq('debito_id', debitoId)
          .order('created_at', { ascending: true }),
        supabase
          .from('disparos_meta')
          .select('*, acoes_carteira(tipo_acao)')
          .eq('debito_id', debitoId)
          .order('created_at', { ascending: true }),
      ])

      const all: TimelineEntry[] = []

      ocs?.forEach((o: any) => {
        all.push({
          id: o.id,
          data: o.created_at,
          canal: o.etapa || 'Manual',
          status: 'Registrado',
          descricao: o.descricao,
          tipo: 'manual',
        })
      })

      disp?.forEach((d: any) => {
        const canal = (d.acoes_carteira as any)?.tipo_acao || 'WhatsApp'
        all.push({
          id: d.id,
          data: d.created_at,
          canal,
          status: d.status,
          descricao: d.mensagem_erro || `Disparo para ${d.telefone_destino || 'N/I'}`,
          tipo: 'sistema',
        })
      })

      all.sort((a, b) => new Date(a.data).getTime() - new Date(b.data).getTime())
      setEntries(all)
      setLoading(false)
    }
    load()
  }, [debitoId, open])

  const canalIcon = (canal: string) => {
    const c = canal.toLowerCase()
    if (c.includes('whatsapp') || c.includes('interação'))
      return <MessageSquare className="w-4 h-4" />
    if (c.includes('email') || c.includes('correios')) return <Mail className="w-4 h-4" />
    if (c.includes('sms') || c.includes('ligação') || c.includes('ligacao'))
      return <Phone className="w-4 h-4" />
    if (
      c.includes('conferência') ||
      c.includes('conferencia') ||
      c.includes('higienização') ||
      c.includes('higienizacao')
    )
      return <FileText className="w-4 h-4" />
    return <User className="w-4 h-4" />
  }

  const statusColor = (status: string) => {
    const s = (status || '').toLowerCase()
    if (
      [
        'entregue',
        'lido',
        'enviado',
        'registrado',
        'concluído',
        'concluido',
        'resposta',
        'replied',
      ].some((x) => s.includes(x))
    )
      return 'bg-emerald-50 text-emerald-700 border-emerald-200'
    if (['processando', 'agendada', 'andamento'].some((x) => s.includes(x)))
      return 'bg-blue-50 text-blue-700 border-blue-200 animate-pulse'
    if (['erro', 'invalido', 'falha', 'sem_telefone', 'sem_email'].some((x) => s.includes(x)))
      return 'bg-red-50 text-red-700 border-red-200'
    return 'bg-slate-50 text-slate-700 border-slate-200'
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl w-[95vw] max-h-[85vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 py-4 border-b shrink-0 bg-slate-50">
          <DialogTitle>Matriz de Ações — Guia {debitoId}</DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-auto px-6 py-4 bg-white">
          {loading ? (
            <div className="flex h-32 items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : entries.length === 0 ? (
            <div className="flex h-32 items-center justify-center text-muted-foreground text-sm">
              Nenhuma ação registrada para este débito.
            </div>
          ) : (
            <div className="space-y-2">
              <div className="grid grid-cols-[40px_140px_130px_130px_1fr] gap-3 items-center px-3 py-2 text-[11px] font-semibold uppercase text-muted-foreground border-b">
                <span></span>
                <span>Data / Hora</span>
                <span>Canal / Etapa</span>
                <span>Status</span>
                <span>Descrição</span>
              </div>
              {entries.map((entry) => (
                <div
                  key={entry.id}
                  className="grid grid-cols-[40px_140px_130px_130px_1fr] gap-3 items-center p-3 rounded-lg border border-border hover:bg-slate-50 transition-colors"
                >
                  <div className="flex items-center justify-center w-8 h-8 rounded-full bg-slate-100 text-slate-600">
                    {canalIcon(entry.canal)}
                  </div>
                  <span className="text-xs text-muted-foreground font-mono">
                    {format(new Date(entry.data), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                  </span>
                  <Badge variant="outline" className="text-xs justify-center">
                    {entry.canal}
                  </Badge>
                  <Badge
                    variant="outline"
                    className={`text-xs justify-center ${statusColor(entry.status)}`}
                  >
                    {entry.status}
                  </Badge>
                  <span className="text-sm text-slate-700 truncate" title={entry.descricao}>
                    {entry.descricao}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
