import { createContext, useContext, useState, useCallback, ReactNode } from 'react'
import { toast } from 'sonner'
import { useAuth } from '@/hooks/use-auth'
import { syncBatch, recordImportHistory } from '@/services/sync-legacy'

interface SyncStoreState {
  isSyncing: boolean
  status: 'idle' | 'syncing' | 'completed' | 'error'
  currentBatch: number
  totalBatches: number
  processedCount: number
  totalCount: number
  error: string | null
  resetPerformed: boolean
}

interface SyncStoreContextValue extends SyncStoreState {
  startSync: (reset: boolean) => Promise<void>
  resetState: () => void
}

const initialState: SyncStoreState = {
  isSyncing: false,
  status: 'idle',
  currentBatch: 0,
  totalBatches: 0,
  processedCount: 0,
  totalCount: 0,
  error: null,
  resetPerformed: false,
}

const BATCH_SIZE = 50
const SyncStoreContext = createContext<SyncStoreContextValue | undefined>(undefined)

export const useSyncStore = () => {
  const context = useContext(SyncStoreContext)
  if (!context) throw new Error('useSyncStore must be used within a SyncStoreProvider')
  return context
}

export const SyncStoreProvider = ({ children }: { children: ReactNode }) => {
  const { user } = useAuth()
  const [state, setState] = useState<SyncStoreState>(initialState)

  const resetState = useCallback(() => setState(initialState), [])

  const startSync = useCallback(
    async (reset: boolean) => {
      setState({ ...initialState, isSyncing: true, status: 'syncing', resetPerformed: reset })

      let offset = 0
      let totalProcessed = 0
      let totalCount = 0
      let batchNum = 0
      let hasMore = true
      let firstBatch = true

      try {
        while (hasMore) {
          const result = await syncBatch({
            offset,
            size: BATCH_SIZE,
            reset: reset && firstBatch,
          })
          firstBatch = false

          if (!result.success) {
            throw new Error(result.error || 'Erro desconhecido na sincronização')
          }

          totalCount = result.total_records
          totalProcessed += result.batch_processed
          batchNum++
          const totalBatches = Math.ceil(totalCount / BATCH_SIZE)
          hasMore = result.has_more

          setState({
            isSyncing: true,
            status: 'syncing',
            currentBatch: batchNum,
            totalBatches,
            processedCount: totalProcessed,
            totalCount,
            error: null,
            resetPerformed: reset,
          })

          offset += BATCH_SIZE
        }

        await recordImportHistory(user?.id, totalProcessed, 'Concluído')

        setState({
          isSyncing: false,
          status: 'completed',
          currentBatch: batchNum,
          totalBatches: batchNum,
          processedCount: totalProcessed,
          totalCount,
          error: null,
          resetPerformed: reset,
        })

        toast.success(
          `Sincronização concluída com sucesso: ${totalProcessed} registros processados.`,
        )
      } catch (err: any) {
        await recordImportHistory(user?.id, totalProcessed, `Erro: ${err.message}`)

        setState({
          ...initialState,
          isSyncing: false,
          status: 'error',
          error: err.message,
          processedCount: totalProcessed,
          totalCount,
          resetPerformed: reset,
        })

        toast.error('Falha na sincronização com o legado')
      }
    },
    [user?.id],
  )

  return (
    <SyncStoreContext.Provider value={{ ...state, startSync, resetState }}>
      {children}
    </SyncStoreContext.Provider>
  )
}
