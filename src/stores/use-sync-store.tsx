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
  triggerSync as triggerSyncService,
  resumeSync as resumeSyncService,
  getSyncProgress,
  getActiveSyncs,
  getResumableSyncs,
  cancelSync as cancelSyncService,
  SyncProgress,
} from '@/services/sync-legacy'

export interface TableSyncState {
  isSyncing: boolean
  status: 'idle' | 'processing' | 'completed' | 'failed' | 'error' | 'cancelled'
  processedCount: number
  totalCount: number
  lastOffset: number
  error: string | null
  statusMessage: string
  syncId: string | null
  canResume: boolean
}

interface SyncStoreContextValue {
  syncStates: Record<string, TableSyncState>
  triggerSync: (table: string) => Promise<void>
  resumeSync: (table: string) => Promise<void>
  cancelSync: (table: string) => Promise<void>
}

const initialTableState: TableSyncState = {
  isSyncing: false,
  status: 'idle',
  processedCount: 0,
  totalCount: 0,
  lastOffset: 0,
  error: null,
  statusMessage: '',
  syncId: null,
  canResume: false,
}

function mapProgressToState(progress: SyncProgress): TableSyncState {
  const isResumable = ['failed', 'error', 'cancelled'].includes(progress.status)
  return {
    isSyncing: progress.status === 'processing',
    status: progress.status as TableSyncState['status'],
    processedCount: progress.processed_records || 0,
    totalCount: progress.total_records || 0,
    lastOffset: progress.last_offset || 0,
    error: progress.error_message,
    canResume: isResumable && (progress.processed_records || 0) > 0,
    statusMessage:
      progress.status === 'completed'
        ? 'Sincronização concluída com sucesso'
        : progress.status === 'failed' || progress.status === 'error'
          ? `Parou em ${progress.processed_records || 0} registros (offset: ${progress.last_offset || 0})`
          : progress.status === 'cancelled'
            ? `Sincronização cancelada — ${progress.processed_records || 0} registros processados`
            : 'Sincronização em andamento no servidor...',
    syncId: progress.id,
  }
}

const SyncStoreContext = createContext<SyncStoreContextValue | undefined>(undefined)

export const useSyncStore = () => {
  const context = useContext(SyncStoreContext)
  if (!context) throw new Error('useSyncStore must be used within a SyncStoreProvider')
  return context
}

export const SyncStoreProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth()
  const [syncStates, setSyncStates] = useState<Record<string, TableSyncState>>({})
  const pollRefs = useRef<Record<string, ReturnType<typeof setInterval>>>({})

  const stopPolling = useCallback((table: string) => {
    if (pollRefs.current[table]) {
      clearInterval(pollRefs.current[table])
      delete pollRefs.current[table]
    }
  }, [])

  const stopAllPolling = useCallback(() => {
    Object.keys(pollRefs.current).forEach((table) => stopPolling(table))
  }, [stopPolling])

  const startPolling = useCallback(
    (table: string, syncId: string) => {
      stopPolling(table)
      pollRefs.current[table] = setInterval(async () => {
        const progress = await getSyncProgress(syncId)
        if (!progress) return

        setSyncStates((prev) => ({
          ...prev,
          [table]: mapProgressToState(progress),
        }))

        if (['completed', 'failed', 'error', 'cancelled'].includes(progress.status)) {
          stopPolling(table)
          if (progress.status === 'completed') {
            toast.success(
              `Sincronização de ${table} concluída: ${progress.processed_records} registros.`,
            )
          } else if (progress.status === 'cancelled') {
            toast.info(`Sincronização de ${table} cancelada`)
          } else {
            toast.error(`Falha na sincronização de ${table}`, {
              description: `Parou em ${progress.processed_records || 0} registros.`,
            })
          }
        }
      }, 3000)
    },
    [stopPolling],
  )

  const handleTriggerSync = useCallback(
    async (table: string) => {
      setSyncStates((prev) => ({
        ...prev,
        [table]: {
          ...initialTableState,
          isSyncing: true,
          status: 'processing',
          statusMessage: 'Iniciando sincronização...',
        },
      }))

      try {
        const result = await triggerSyncService(table)
        if (result.success && result.syncId) {
          const isExisting = result.message?.includes('já em andamento')
          setSyncStates((prev) => ({
            ...prev,
            [table]: {
              ...initialTableState,
              syncId: result.syncId!,
              isSyncing: true,
              status: 'processing',
              processedCount: result.processed_records || 0,
              totalCount: result.total_records || 0,
              statusMessage: isExisting
                ? 'Sincronização já está em andamento'
                : 'Sincronização em andamento no servidor...',
            },
          }))
          startPolling(table, result.syncId)
          if (isExisting) toast.info(`Sincronização de ${table} já está em andamento`)
        } else {
          throw new Error(result.message || 'Erro ao iniciar sincronização')
        }
      } catch (err: any) {
        setSyncStates((prev) => ({
          ...prev,
          [table]: {
            ...initialTableState,
            status: 'failed',
            error: err.message,
            statusMessage: `Erro: ${err.message}`,
          },
        }))
        toast.error(`Falha ao iniciar sincronização de ${table}`, { description: err.message })
      }
    },
    [startPolling],
  )

  const handleResumeSync = useCallback(
    async (table: string) => {
      const currentState = syncStates[table]
      setSyncStates((prev) => ({
        ...prev,
        [table]: {
          ...(prev[table] || initialTableState),
          isSyncing: true,
          status: 'processing',
          error: null,
          canResume: false,
          statusMessage: 'Retomando sincronização...',
        },
      }))

      try {
        const result = await resumeSyncService(table, currentState?.syncId || undefined)
        if (result.success && result.syncId) {
          setSyncStates((prev) => ({
            ...prev,
            [table]: {
              ...initialTableState,
              syncId: result.syncId,
              isSyncing: true,
              status: 'processing',
              processedCount: result.processed_records || prev[table]?.processedCount || 0,
              totalCount: result.total_records || prev[table]?.totalCount || 0,
              lastOffset: result.last_offset || prev[table]?.lastOffset || 0,
              statusMessage: 'Sincronização retomada em segundo plano...',
            },
          }))
          startPolling(table, result.syncId)
          toast.success(`Sincronização de ${table} retomada`)
        } else {
          throw new Error(result.message || 'Erro ao retomar sincronização')
        }
      } catch (err: any) {
        setSyncStates((prev) => ({
          ...prev,
          [table]: {
            ...(prev[table] || initialTableState),
            isSyncing: false,
            status: 'failed',
            error: err.message,
            canResume: true,
            statusMessage: `Erro ao retomar: ${err.message}`,
          },
        }))
        toast.error(`Falha ao retomar sincronização de ${table}`, { description: err.message })
      }
    },
    [syncStates, startPolling],
  )

  const handleCancelSync = useCallback(
    async (table: string) => {
      const currentState = syncStates[table]
      if (!currentState?.syncId || !currentState.isSyncing) return
      try {
        await cancelSyncService(currentState.syncId)
        setSyncStates((prev) => ({
          ...prev,
          [table]: {
            ...(prev[table] || initialTableState),
            isSyncing: false,
            status: 'cancelled',
            canResume: true,
            statusMessage: 'Sincronização cancelada pelo usuário',
          },
        }))
        stopPolling(table)
        toast.success(`Sincronização de ${table} cancelada`)
      } catch (err: any) {
        toast.error(`Erro ao cancelar sincronização de ${table}`, { description: err.message })
      }
    },
    [syncStates, stopPolling],
  )

  useEffect(() => {
    if (!user) return
    const checkSyncStates = async () => {
      const [activeSyncs, resumableSyncs] = await Promise.all([
        getActiveSyncs(),
        getResumableSyncs(),
      ])

      const newStates: Record<string, TableSyncState> = {}

      activeSyncs.forEach((sync) => {
        const table = sync.target_table || 'DEBITOSMESV'
        newStates[table] = mapProgressToState(sync)
        startPolling(table, sync.id)
      })

      resumableSyncs.forEach((sync) => {
        const table = sync.target_table || 'DEBITOSMESV'
        if (!newStates[table]) {
          newStates[table] = mapProgressToState(sync)
        }
      })

      if (Object.keys(newStates).length > 0) {
        setSyncStates((prev) => ({ ...prev, ...newStates }))
      }
    }
    checkSyncStates()
    return () => stopAllPolling()
  }, [user, startPolling, stopAllPolling])

  return (
    <SyncStoreContext.Provider
      value={{
        syncStates,
        triggerSync: handleTriggerSync,
        resumeSync: handleResumeSync,
        cancelSync: handleCancelSync,
      }}
    >
      {children}
    </SyncStoreContext.Provider>
  )
}
