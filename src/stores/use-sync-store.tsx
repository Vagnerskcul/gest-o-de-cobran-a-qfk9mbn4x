import {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
  useRef,
  ReactNode,
} from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/use-auth'
import {
  triggerSync,
  getSyncProgress,
  getActiveSync,
  cancelSync,
  SyncProgress,
} from '@/services/sync-legacy'

interface SyncStoreState {
  isSyncing: boolean
  status: 'idle' | 'processing' | 'completed' | 'failed' | 'error' | 'cancelled'
  processedCount: number
  totalCount: number
  error: string | null
  statusMessage: string
  syncId: string | null
}

interface SyncStoreContextValue extends SyncStoreState {
  triggerSync: (targetTable?: string) => Promise<void>
  cancelActiveSync: () => Promise<void>
  resetState: () => void
}

const initialState: SyncStoreState = {
  isSyncing: false,
  status: 'idle',
  processedCount: 0,
  totalCount: 0,
  error: null,
  statusMessage: '',
  syncId: null,
}

const SyncStoreContext = createContext<SyncStoreContextValue | undefined>(undefined)

export const useSyncStore = () => {
  const context = useContext(SyncStoreContext)
  if (!context) throw new Error('useSyncStore must be used within a SyncStoreProvider')
  return context
}

function mapProgressToState(progress: SyncProgress): Partial<SyncStoreState> {
  return {
    isSyncing: progress.status === 'processing',
    status: progress.status as SyncStoreState['status'],
    processedCount: progress.processed_records || 0,
    totalCount: progress.total_records || 0,
    error: progress.error_message,
    statusMessage:
      progress.status === 'completed'
        ? 'Sincronização concluída com sucesso'
        : progress.status === 'failed' || progress.status === 'error'
          ? `Erro: ${progress.error_message}`
          : progress.status === 'cancelled'
            ? 'Sincronização cancelada pelo usuário'
            : 'Sincronização em andamento no servidor...',
    syncId: progress.id,
  }
}

export const SyncStoreProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth()
  const [state, setState] = useState<SyncStoreState>(initialState)
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const stopPolling = useCallback(() => {
    if (pollRef.current) {
      clearInterval(pollRef.current)
      pollRef.current = null
    }
  }, [])

  const startPolling = useCallback(
    (syncId: string) => {
      stopPolling()
      pollRef.current = setInterval(async () => {
        const progress = await getSyncProgress(syncId)
        if (!progress) return

        setState((prev) => ({ ...prev, ...mapProgressToState(progress) }))

        if (['completed', 'failed', 'error', 'cancelled'].includes(progress.status)) {
          stopPolling()
          if (progress.status === 'completed') {
            toast.success(
              `Sincronização concluída: ${progress.processed_records} registros processados.`,
            )
          } else if (progress.status === 'cancelled') {
            toast.info('Sincronização cancelada', {
              description: 'O processamento foi interrompido.',
            })
          } else {
            toast.error('Falha na sincronização', {
              description: progress.error_message || undefined,
            })
          }
        }
      }, 3000)
    },
    [stopPolling],
  )

  const handleTriggerSync = useCallback(
    async (targetTable?: string) => {
      const table = typeof targetTable === 'string' ? targetTable : undefined

      setState({
        ...initialState,
        isSyncing: true,
        status: 'processing',
        statusMessage: 'Iniciando sincronização...',
      })

      try {
        const result = await triggerSync(table)

        if (result.success && result.syncId) {
          const isExisting = result.message?.includes('já em andamento')
          setState((prev) => ({
            ...prev,
            syncId: result.syncId!,
            isSyncing: true,
            status: 'processing',
            processedCount: result.processed_records || 0,
            totalCount: result.total_records || 0,
            statusMessage: isExisting
              ? 'Sincronização já está em andamento'
              : 'Sincronização em andamento no servidor...',
          }))
          startPolling(result.syncId)
          if (isExisting) toast.info('Sincronização já está em andamento')
        } else {
          throw new Error(result.message || 'Erro ao iniciar sincronização')
        }
      } catch (err: any) {
        setState({
          ...initialState,
          status: 'failed',
          error: err.message,
          statusMessage: `Erro: ${err.message}`,
        })
        toast.error('Falha ao iniciar sincronização', { description: err.message })
      }
    },
    [startPolling],
  )

  const cancelActiveSync = useCallback(async () => {
    if (!state.syncId || !state.isSyncing) return
    try {
      await cancelSync(state.syncId)
      setState((prev) => ({
        ...prev,
        isSyncing: false,
        status: 'cancelled',
        statusMessage: 'Sincronização cancelada pelo usuário',
      }))
      stopPolling()
      toast.success('Sincronização cancelada com sucesso')
    } catch (err: any) {
      toast.error('Erro ao cancelar sincronização', { description: err.message })
    }
  }, [state.syncId, state.isSyncing, stopPolling])

  const resetState = useCallback(() => {
    stopPolling()
    setState(initialState)
  }, [stopPolling])

  useEffect(() => {
    if (!user) return
    const checkActiveSync = async () => {
      const active = await getActiveSync()
      if (active) {
        setState((prev) => ({ ...prev, ...mapProgressToState(active) }))
        startPolling(active.id)
      }
    }
    checkActiveSync()
    return () => stopPolling()
  }, [user, startPolling, stopPolling])

  return (
    <SyncStoreContext.Provider
      value={{ ...state, triggerSync: handleTriggerSync, cancelActiveSync, resetState }}
    >
      {children}
    </SyncStoreContext.Provider>
  )
}
