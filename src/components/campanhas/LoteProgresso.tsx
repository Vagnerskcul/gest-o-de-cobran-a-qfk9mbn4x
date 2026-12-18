import { useCallback, useEffect, useRef, useState } from 'react'
import { Layers, Loader2, PlayCircle, StopCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  acionarLotesPendentes,
  cancelarDisparoLote,
  fetchCampanhaLoteState,
  retomarDisparoLote,
  type CampanhaLoteState,
} from '@/services/campanha-lotes'

const STATUS_LABEL: Record<CampanhaLoteState['status'], string> = {
  Na_fila: 'Na fila',
  Processando: 'Enviando lote',
  Aguardando: 'Aguardando próximo lote',
  Concluída: 'Concluída',
  Cancelada: 'Cancelada',
  Erro: 'Erro',
}

const STATUS_COR: Record<CampanhaLoteState['status'], string> = {
  Na_fila: 'text-primary',
  Processando: 'text-primary',
  Aguardando: 'text-amber-600',
  Concluída: 'text-emerald-600',
  Cancelada: 'text-red-600',
  Erro: 'text-red-600',
}

const ATIVOS: CampanhaLoteState['status'][] = ['Na_fila', 'Processando', 'Aguardando']

interface LoteProgressoProps {
  campanhaId: string
  /** Chamado sempre que o estado muda (ex.: para recarregar a lista de disparos) */
  onAtualizado?: (state: CampanhaLoteState | null) => void
}

/**
 * Acompanha o disparo em lotes de uma campanha: lote atual, enviados, próximo horário,
 * com opção de cancelar ou retomar. Enquanto aberto, também "empurra" o próximo lote quando
 * o horário chega (reforço ao agendador do banco).
 */
export function LoteProgresso({ campanhaId, onAtualizado }: LoteProgressoProps) {
  const [state, setState] = useState<CampanhaLoteState | null>(null)
  const [carregado, setCarregado] = useState(false)
  const [acao, setAcao] = useState<'cancelar' | 'retomar' | null>(null)
  const ultimoEmpurrao = useRef(0)
  const onAtualizadoRef = useRef(onAtualizado)
  onAtualizadoRef.current = onAtualizado

  const carregar = useCallback(async () => {
    const s = await fetchCampanhaLoteState(campanhaId)
    setState(s)
    setCarregado(true)
    onAtualizadoRef.current?.(s)

    const vencido =
      s &&
      (s.status === 'Na_fila' || s.status === 'Aguardando') &&
      (!s.proximo_lote_em || new Date(s.proximo_lote_em).getTime() <= Date.now())
    if (vencido && Date.now() - ultimoEmpurrao.current > 60_000) {
      ultimoEmpurrao.current = Date.now()
      acionarLotesPendentes()
    }
  }, [campanhaId])

  useEffect(() => {
    let ativo = true
    const tick = () => {
      // Não consulta o banco com a aba do navegador em segundo plano
      if (ativo && document.visibilityState === 'visible') carregar()
    }
    tick()
    const timer = setInterval(tick, 15_000)
    return () => {
      ativo = false
      clearInterval(timer)
    }
  }, [carregar])

  if (!carregado || !state) return null

  const processados = state.disparos_enviados + state.disparos_falha
  const pct =
    state.total_disparos > 0
      ? Math.min(
          100,
          ((state.total_disparos - state.disparos_restantes) / state.total_disparos) * 100,
        )
      : 0
  const ativo = ATIVOS.includes(state.status)
  const loteExibido = ativo
    ? Math.min(state.lote_atual + 1, Math.max(state.total_lotes, 1))
    : state.lotes_concluidos

  const handleCancelar = async () => {
    setAcao('cancelar')
    const ok = await cancelarDisparoLote(campanhaId)
    setAcao(null)
    if (ok) {
      toast.success('Disparo cancelado. Os próximos lotes não serão enviados.')
      carregar()
    } else {
      toast.error('Não foi possível cancelar o disparo em lotes.')
    }
  }

  const handleRetomar = async () => {
    setAcao('retomar')
    const ok = await retomarDisparoLote(campanhaId)
    setAcao(null)
    if (ok) {
      toast.success('Disparo retomado. O próximo lote sai em instantes.')
      carregar()
    } else {
      toast.error('Não foi possível retomar o disparo em lotes.')
    }
  }

  return (
    <div className="bg-white border rounded-lg p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Layers className="w-4 h-4 text-primary" />
          Disparo em lotes · Lote {loteExibido} de {state.total_lotes}
          <span className={`font-semibold ${STATUS_COR[state.status]}`}>
            · {STATUS_LABEL[state.status]}
          </span>
        </div>
        <span className="text-xs text-slate-600">
          {state.disparos_por_lote} por lote, a cada {state.intervalo_minutos} min
        </span>
      </div>

      <Progress value={pct} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-slate-600">
          {state.disparos_enviados} enviados · {state.disparos_falha} falhas ·{' '}
          {state.disparos_restantes} restantes de {state.total_disparos}
          {processados === 0 && state.status === 'Na_fila' && ' · 1º lote saindo agora'}
          {state.proximo_lote_em &&
            state.status === 'Aguardando' &&
            ` · próximo lote às ${new Date(state.proximo_lote_em).toLocaleTimeString('pt-BR', {
              hour: '2-digit',
              minute: '2-digit',
            })}`}
        </span>
        {ativo && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
            disabled={acao !== null}
            onClick={handleCancelar}
          >
            {acao === 'cancelar' ? (
              <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
            ) : (
              <StopCircle className="w-4 h-4 mr-1.5" />
            )}
            Cancelar disparo
          </Button>
        )}
        {(state.status === 'Cancelada' || state.status === 'Erro') &&
          state.disparos_restantes > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={acao !== null}
              onClick={handleRetomar}
            >
              {acao === 'retomar' ? (
                <Loader2 className="w-4 h-4 mr-1.5 animate-spin" />
              ) : (
                <PlayCircle className="w-4 h-4 mr-1.5" />
              )}
              Retomar disparo
            </Button>
          )}
      </div>
    </div>
  )
}
