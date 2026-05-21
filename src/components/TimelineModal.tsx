import { useEffect, useState } from 'react'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import {
  Loader2,
  CheckCircle2,
  FileText,
  MessageSquare,
  Mail,
  Phone,
  AlertTriangle,
  ArrowRight,
} from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'

const ETAPAS = [
  { id: 'conferencia', label: 'Conferência Débito', icon: CheckCircle2 },
  { id: 'higienizacao', label: 'Higienização', icon: FileText },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageSquare },
  { id: 'sms', label: 'SMS', icon: MessageSquare },
  { id: 'email', label: 'E-mail', icon: Mail },
  { id: 'ligacao', label: 'Ligação', icon: Phone },
  { id: 'correios', label: 'Correios', icon: Mail },
  { id: 'negativacao', label: 'Negativação', icon: AlertTriangle },
  { id: 'protesto', label: 'Protesto', icon: AlertTriangle },
  { id: 'execucao', label: 'Execução Fiscal', icon: ArrowRight },
]

type Ocorrencia = {
  id: string
  data: string
  descricao: string
  autor: string
  tipo: 'manual' | 'sistema'
  status?: string
}

interface TimelineModalProps {
  debitoId: number | null
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function TimelineModal({ debitoId, open, onOpenChange }: TimelineModalProps) {
  const [loading, setLoading] = useState(false)
  const [ocorrenciasPorEtapa, setOcorrenciasPorEtapa] = useState<Record<string, Ocorrencia[]>>({})

  useEffect(() => {
    if (!open || !debitoId) return

    const loadTimeline = async () => {
      setLoading(true)
      const { data: ocs } = await supabase
        .from('ocorrencias_debito' as any)
        .select('*')
        .eq('debito_id', debitoId)
        .order('created_at', { ascending: true })

      const { data: disp } = await supabase
        .from('disparos_meta')
        .select('*, acoes_carteira(tipo_acao)')
        .eq('debito_id', debitoId)
        .order('created_at', { ascending: true })

      const grouped: Record<string, Ocorrencia[]> = {}
      ETAPAS.forEach((e) => (grouped[e.id] = []))

      ocs?.forEach((o: any) => {
        if (grouped[o.etapa]) {
          grouped[o.etapa].push({
            id: o.id,
            data: o.created_at,
            descricao: o.descricao,
            autor: 'Usuário',
            tipo: 'manual',
          })
        }
      })

      disp?.forEach((d) => {
        const tipoAcao = (d.acoes_carteira as any)?.tipo_acao?.toLowerCase()
        const etapaId = tipoAcao === 'email' ? 'email' : tipoAcao === 'sms' ? 'sms' : 'whatsapp'
        if (grouped[etapaId]) {
          grouped[etapaId].push({
            id: d.id,
            data: d.created_at,
            descricao: `Disparo automático para ${d.telefone_destino || 'N/I'}. Status: ${d.status}. ${d.mensagem_erro || ''}`,
            autor: 'Sistema',
            tipo: 'sistema',
            status: d.status,
          })
        }
      })

      setOcorrenciasPorEtapa(grouped)
      setLoading(false)
    }

    loadTimeline()
  }, [debitoId, open])

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-6xl w-[95vw] max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="px-6 py-4 border-b shrink-0 bg-slate-50">
          <DialogTitle>Linha do Tempo de Cobrança - Guia {debitoId}</DialogTitle>
        </DialogHeader>

        <div className="flex-1 overflow-x-auto overflow-y-auto px-6 py-12 bg-white">
          {loading ? (
            <div className="flex h-32 items-center justify-center">
              <Loader2 className="w-8 h-8 animate-spin text-primary" />
            </div>
          ) : (
            <div className="flex w-max min-w-full px-4 gap-8">
              {ETAPAS.map((etapa, index) => {
                const ocorrencias = ocorrenciasPorEtapa[etapa.id] || []
                const hasOccurrences = ocorrencias.length > 0

                const nodeBgClass = hasOccurrences
                  ? 'bg-emerald-500 border-emerald-600 text-white'
                  : 'bg-slate-100 border-slate-300 text-slate-400'
                const lineClass = hasOccurrences ? 'bg-emerald-400' : 'bg-slate-200'

                return (
                  <div
                    key={etapa.id}
                    className="relative flex flex-col items-center w-[250px] shrink-0"
                  >
                    {/* Connection Line */}
                    {index < ETAPAS.length - 1 && (
                      <div className={`absolute top-6 left-[50%] w-full h-1 z-0 ${lineClass}`} />
                    )}

                    {/* Node Circle */}
                    <div
                      className={`w-12 h-12 rounded-full border-2 flex items-center justify-center shadow-sm z-10 shrink-0 transition-colors ${nodeBgClass}`}
                    >
                      <etapa.icon className="w-5 h-5" />
                    </div>

                    {/* Content below Node */}
                    <div className="mt-4 flex flex-col items-center w-full px-2">
                      <h3
                        className={`text-sm font-semibold mb-4 text-center ${hasOccurrences ? 'text-emerald-700' : 'text-slate-600'}`}
                      >
                        {etapa.label}
                      </h3>

                      {ocorrencias.length > 0 && (
                        <div className="space-y-3 mb-4 w-full">
                          {ocorrencias.map((o) => (
                            <div
                              key={o.id}
                              className={`p-3 rounded-md border text-xs shadow-sm text-left ${o.tipo === 'sistema' ? 'bg-slate-50 border-slate-200' : 'bg-white border-blue-100'}`}
                            >
                              <div className="flex justify-between items-start mb-1.5 flex-col gap-1">
                                <span
                                  className={`font-semibold ${o.tipo === 'sistema' ? 'text-slate-600' : 'text-blue-700'}`}
                                >
                                  {o.tipo === 'sistema' ? 'Ação Automática' : 'Registro Manual'}
                                </span>
                                <span className="text-[10px] text-slate-500 font-mono">
                                  {format(new Date(o.data), 'dd/MM/yyyy HH:mm', { locale: ptBR })}
                                </span>
                              </div>
                              <p className="text-slate-700 mt-1 leading-relaxed">{o.descricao}</p>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
