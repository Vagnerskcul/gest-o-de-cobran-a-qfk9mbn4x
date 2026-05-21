import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { Label } from '@/components/ui/label'
import {
  Loader2,
  CheckCircle2,
  FileText,
  MessageSquare,
  Mail,
  Phone,
  AlertTriangle,
  ArrowRight,
  Plus,
} from 'lucide-react'
import { format } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/use-auth'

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

export default function ReguaCobranca() {
  const [searchParams, setSearchParams] = useSearchParams()
  const carteiraId = searchParams.get('carteiraId')
  const debitoId = searchParams.get('debitoId')

  const { user } = useAuth()
  const [carteiras, setCarteiras] = useState<any[]>([])
  const [debitos, setDebitos] = useState<any[]>([])

  const [ocorrenciasPorEtapa, setOcorrenciasPorEtapa] = useState<Record<string, Ocorrencia[]>>({})
  const [loadingTimeline, setLoadingTimeline] = useState(false)
  const [addingEtapa, setAddingEtapa] = useState<string | null>(null)
  const [novaOcorrencia, setNovaOcorrencia] = useState('')

  useEffect(() => {
    supabase
      .from('carteiras')
      .select('id, nome')
      .order('created_at', { ascending: false })
      .then(({ data }) => {
        setCarteiras(data || [])
      })
  }, [])

  useEffect(() => {
    if (carteiraId) {
      supabase
        .from('carteira_debitos')
        .select(`
          debito_id,
          Debitos_imoveis:Debitos (
            IdGuia,
            VlrTotalGuia,
            Fisicos (
              Fisico_outros (
                EhPrincipal,
                Contribuintes (
                  Nome
                )
              )
            )
          )
        `)
        .eq('carteira_id', carteiraId)
        .then(({ data }) => {
          if (data) {
            const mapped = data.map((item: any) => {
              const debito = item.Debitos_imoveis
              const fisico = Array.isArray(debito?.Fisicos) ? debito?.Fisicos[0] : debito?.Fisicos
              const fisicoOutros = Array.isArray(fisico?.Fisico_outros)
                ? fisico?.Fisico_outros
                : fisico?.Fisico_outros
                  ? [fisico?.Fisico_outros]
                  : []
              const principal =
                fisicoOutros.find((fo: any) => fo.EhPrincipal === 'SIM') || fisicoOutros[0]
              const contribuinte = Array.isArray(principal?.Contribuintes)
                ? principal?.Contribuintes[0]
                : principal?.Contribuintes

              return {
                id: debito?.IdGuia?.toString(),
                nome: contribuinte?.Nome || 'N/I',
                valor: debito?.VlrTotalGuia || 0,
              }
            })
            setDebitos(mapped)
          } else {
            setDebitos([])
          }
        })
    } else {
      setDebitos([])
    }
  }, [carteiraId])

  const loadTimeline = async () => {
    if (!debitoId) {
      setOcorrenciasPorEtapa({})
      return
    }

    setLoadingTimeline(true)

    const { data: ocs } = await supabase
      .from('ocorrencias_debito' as any)
      .select('*')
      .eq('debito_id', Number(debitoId))
      .order('created_at', { ascending: true })

    const { data: disp } = await supabase
      .from('disparos_meta')
      .select('*, acoes_carteira(tipo_acao)')
      .eq('debito_id', Number(debitoId))
      .order('created_at', { ascending: true })

    const grouped: Record<string, Ocorrencia[]> = {}
    ETAPAS.forEach((e) => (grouped[e.id] = []))

    ocs?.forEach((o: any) => {
      if (grouped[o.etapa]) {
        grouped[o.etapa].push({
          id: o.id,
          data: o.created_at,
          descricao: o.descricao,
          autor: 'Usuário Logado',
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
    setLoadingTimeline(false)
  }

  useEffect(() => {
    loadTimeline()
  }, [debitoId])

  const handleCarteiraChange = (val: string) => {
    setSearchParams((prev) => {
      prev.set('carteiraId', val)
      prev.delete('debitoId')
      return prev
    })
  }

  const handleDebitoChange = (val: string) => {
    setSearchParams((prev) => {
      prev.set('debitoId', val)
      return prev
    })
  }

  const saveOcorrencia = async (etapaId: string) => {
    if (!novaOcorrencia.trim() || !debitoId || !carteiraId) return

    try {
      const { error } = await supabase.from('ocorrencias_debito' as any).insert({
        debito_id: Number(debitoId),
        carteira_id: carteiraId,
        etapa: etapaId,
        descricao: novaOcorrencia.trim(),
        user_id: user?.id,
      })

      if (error) throw error

      toast.success('Ocorrência registrada com sucesso!')
      setNovaOcorrencia('')
      setAddingEtapa(null)
      loadTimeline()
    } catch (err: any) {
      toast.error('Erro ao registrar ocorrência', { description: err.message })
    }
  }

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full overflow-hidden">
      <div className="bg-white border-b border-border p-6 shadow-sm shrink-0">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
              Régua de Cobrança
            </h2>
            <p className="text-muted-foreground mt-1 text-sm">
              Acompanhe a linha do tempo de recuperação em formato horizontal e registre interações
              com o contribuinte.
            </p>
          </div>
        </div>

        <div className="flex flex-col md:flex-row gap-4 mt-6">
          <div className="w-full md:w-1/3">
            <Label className="text-xs mb-1.5 block text-slate-500 uppercase font-semibold">
              Carteira
            </Label>
            <Select value={carteiraId || ''} onValueChange={handleCarteiraChange}>
              <SelectTrigger className="bg-slate-50">
                <SelectValue placeholder="Selecione a carteira..." />
              </SelectTrigger>
              <SelectContent>
                {carteiras.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.nome}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="w-full md:w-2/3">
            <Label className="text-xs mb-1.5 block text-slate-500 uppercase font-semibold">
              Débito / Contribuinte
            </Label>
            <Select
              value={debitoId || ''}
              onValueChange={handleDebitoChange}
              disabled={!carteiraId || debitos.length === 0}
            >
              <SelectTrigger className="bg-slate-50">
                <SelectValue
                  placeholder={
                    !carteiraId ? 'Selecione a carteira primeiro' : 'Selecione o débito...'
                  }
                />
              </SelectTrigger>
              <SelectContent>
                {debitos.map((d) => (
                  <SelectItem key={d.id} value={d.id}>
                    Guia {d.id} - {d.nome} -{' '}
                    {new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(
                      d.valor,
                    )}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        </div>
      </div>

      <div className="p-6 flex-1 overflow-x-auto overflow-y-auto">
        {!debitoId ? (
          <div className="flex flex-col h-full items-center justify-center text-muted-foreground py-12">
            <AlertTriangle className="w-12 h-12 mb-4 text-slate-300" />
            <h3 className="text-lg font-medium text-slate-700 mb-2">Nenhum Débito Selecionado</h3>
            <p className="text-sm text-slate-500 max-w-md text-center">
              Selecione uma carteira e um débito acima para visualizar a linha do tempo da Régua de
              Cobrança e adicionar ocorrências.
            </p>
          </div>
        ) : loadingTimeline ? (
          <div className="flex h-full items-center justify-center">
            <Loader2 className="w-8 h-8 animate-spin text-primary" />
          </div>
        ) : (
          <div className="flex w-max min-w-full pb-12 pt-8 px-4 gap-8">
            {ETAPAS.map((etapa, index) => {
              const ocorrencias = ocorrenciasPorEtapa[etapa.id] || []
              const isAdding = addingEtapa === etapa.id
              const hasOccurrences = ocorrencias.length > 0

              const nodeBgClass = hasOccurrences
                ? 'bg-emerald-500 border-emerald-600 text-white'
                : 'bg-slate-100 border-slate-300 text-slate-400'
              const lineClass = hasOccurrences ? 'bg-emerald-400' : 'bg-slate-200'

              return (
                <div
                  key={etapa.id}
                  className="relative flex flex-col items-center w-[300px] shrink-0"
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

                    {isAdding ? (
                      <div className="bg-white p-3 rounded-md border border-primary/20 w-full shadow-sm">
                        <Textarea
                          placeholder="Descreva a ocorrência..."
                          value={novaOcorrencia}
                          onChange={(e) => setNovaOcorrencia(e.target.value)}
                          className="mb-3 min-h-[80px] text-xs resize-none"
                          autoFocus
                        />
                        <div className="flex gap-2 justify-end">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setAddingEtapa(null)}
                            className="h-7 text-xs"
                          >
                            Cancelar
                          </Button>
                          <Button
                            size="sm"
                            onClick={() => saveOcorrencia(etapa.id)}
                            disabled={!novaOcorrencia.trim()}
                            className="h-7 text-xs"
                          >
                            Salvar
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => {
                          setAddingEtapa(etapa.id)
                          setNovaOcorrencia('')
                        }}
                        className="text-slate-400 hover:text-primary mt-2 text-xs"
                      >
                        <Plus className="w-3.5 h-3.5 mr-1" /> Adicionar
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
