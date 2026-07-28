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
  continueSync as continueSyncService,
  resumeSync as resumeSyncService,
  getResumableSyncs,
  markSyncsInterrupted,
  cancelSync as cancelSyncService,
  SyncProgress,
  SyncChunkResponse,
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
    isSyncing: false,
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
            : 'Pronto para retomar',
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
  const cancelRef = useRef<Record<string, boolean>>({})

  const updateTableState = useCallback((table: string, updates: Partial<TableSyncState>) => {
    setSyncStates((prev) => ({
      ...prev,
      [table]: { ...(prev[table] || initialTableState), ...updates },
    }))
  }, [])

  const applyChunkResult = useCallback(
    (table: string, result: SyncChunkResponse): { done: boolean; nextOffset: number | null } => {
      const synced = result.synced ?? 0
      const total = result.total ?? 0
      const done = result.done === true || result.next_offset == null

      updateTableState(table, {
        syncId: result.syncId ?? undefined,
        isSyncing: !done,
        processedCount: synced,
        totalCount: total,
        lastOffset: result.next_offset ?? 0,
        status: done ? 'completed' : 'processing',
        canResume: false,
        statusMessage: done
          ? 'Sincronização concluída com sucesso'
          : `Sincronizando… ${synced} de ${total} registros`,
      })

      if (done) {
        toast.success(`Sincronização de ${table} concluída: ${synced} registros.`)
        return { done: true, nextOffset: null }
      }
      return { done: false, nextOffset: result.next_offset ?? null }
    },
    [updateTableState],
  )

  const runSyncLoop = useCallback(
    async (table: string, syncId: string, startOffset: number) => {
      let offset = startOffset
      while (!cancelRef.current[table]) {
        try {
          const result = await continueSyncService(syncId, offset, table)
          if (!result.success) throw new Error(result.message || result.error)
          const { done, nextOffset } = applyChunkResult(table, result)
          if (done || nextOffset == null) return
          offset = nextOffset
        } catch (err: any) {
          updateTableState(table, {
            isSyncing: false,
            status: 'failed',
            error: err.message,
            canResume: true,
            statusMessage: `Erro: ${err.message}`,
          })
          toast.error(`Falha na sincronização de ${table}`, { description: err.message })
          return
        }
      }
      updateTableState(table, {
        isSyncing: false,
        status: 'cancelled',
        canResume: true,
        statusMessage: 'Sincronização cancelada pelo usuário',
      })
    },
    [applyChunkResult, updateTableState],
  )

  const handleTriggerSync = useCallback(
    async (table: string) => {
      cancelRef.current[table] = false
      updateTableState(table, {
        ...initialTableState,
        isSyncing: true,
        status: 'processing',
        statusMessage: 'Iniciando sincronização...',
      })
      try {
        const result = await triggerSyncService(table)
        if (!result.success) throw new Error(result.message || 'Erro ao iniciar sincronização')
        const { done, nextOffset } = applyChunkResult(table, result)
        if (!done && nextOffset != null) {
          await runSyncLoop(table, result.syncId!, nextOffset)
        }
      } catch (err: any) {
        updateTableState(table, {
          isSyncing: false,
          status: 'failed',
          error: err.message,
          canResume: true,
          statusMessage: `Erro: ${err.message}`,
        })
        toast.error(`Falha ao iniciar sincronização de ${table}`, { description: err.message })
      }
    },
    [applyChunkResult, runSyncLoop, updateTableState],
  )

  const handleResumeSync = useCallback(
    async (table: string) => {
      const currentState = syncStates[table]
      cancelRef.current[table] = false
      updateTableState(table, {
        isSyncing: true,
        status: 'processing',
        error: null,
        canResume: false,
        statusMessage: 'Retomando sincronização...',
      })
      try {
        const result = await resumeSyncService(table, currentState?.syncId || undefined)
        if (!result.success) throw new Error(result.message || 'Erro ao retomar sincronização')
        const { done, nextOffset } = applyChunkResult(table, result)
        if (!done && nextOffset != null) {
          await runSyncLoop(table, result.syncId!, nextOffset)
        }
      } catch (err: any) {
        updateTableState(table, {
          isSyncing: false,
          status: 'failed',
          error: err.message,
          canResume: true,
          statusMessage: `Erro ao retomar: ${err.message}`,
        })
        toast.error(`Falha ao retomar sincronização de ${table}`, { description: err.message })
      }
    },
    [syncStates, applyChunkResult, runSyncLoop, updateTableState],
  )

  const handleCancelSync = useCallback(
    async (table: string) => {
      const currentState = syncStates[table]
      if (!currentState?.syncId || !currentState.isSyncing) return
      cancelRef.current[table] = true
      try {
        await cancelSyncService(currentState.syncId)
        toast.success(`Sincronização de ${table} cancelada`)
      } catch (err: any) {
        toast.error(`Erro ao cancelar sincronização de ${table}`, { description: err.message })
      }
    },
    [syncStates],
  )

  useEffect(() => {
    if (!user) return
    const checkSyncStates = async () => {
      await markSyncsInterrupted()
      const resumableSyncs = await getResumableSyncs()
      const newStates: Record<string, TableSyncState> = {}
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
  }, [user])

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
