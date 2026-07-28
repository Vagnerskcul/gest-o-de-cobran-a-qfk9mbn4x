import {
  Database,
  Loader2,
  RefreshCw,
  PlayCircle,
  XCircle,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { TableSyncState } from '@/stores/use-sync-store'

interface TableSyncCardProps {
  table: string
  label: string
  state: TableSyncState | undefined
  onTrigger: () => void
  onResume: () => void
  onCancel: () => void
}

export function TableSyncCard({
  table,
  label,
  state,
  onTrigger,
  onResume,
  onCancel,
}: TableSyncCardProps) {
  const isSyncing = state?.isSyncing ?? false
  const canResume = state?.canResume ?? false
  const progressPct =
    state && state.totalCount > 0 ? Math.round((state.processedCount / state.totalCount) * 100) : 0

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-primary" />
            <span className="font-medium text-sm">{label}</span>
          </div>
          {isSyncing && <Badge className="bg-blue-600 hover:bg-blue-700">Sincronizando</Badge>}
          {state?.status === 'completed' && (
            <Badge className="bg-emerald-600 hover:bg-emerald-700">Concluído</Badge>
          )}
          {canResume && <Badge variant="destructive">Interrompido</Badge>}
        </div>

        {isSyncing && state && (
          <div className="space-y-2">
            <div className="flex justify-between text-xs">
              <span className="font-medium">{state.statusMessage}</span>
              <span className="text-muted-foreground">
                {state.totalCount > 0 ? `${progressPct}%` : '...'}
              </span>
            </div>
            <Progress value={progressPct} className="h-2" />
            <p className="text-xs text-muted-foreground">
              {state.processedCount} {state.totalCount > 0 ? `de ${state.totalCount}` : '...'}
            </p>
          </div>
        )}

        {canResume && state && (
          <div className="space-y-2">
            <Progress value={progressPct} className="h-2" />
            <p className="text-xs text-muted-foreground">
              {state.processedCount} {state.totalCount > 0 ? `de ${state.totalCount}` : ''}
              {state.lastOffset > 0 && ` • Offset: ${state.lastOffset}`}
            </p>
          </div>
        )}

        {state?.status === 'completed' && (
          <p className="text-xs text-emerald-600">{state.processedCount} registros processados.</p>
        )}

        {(state?.status === 'failed' || state?.status === 'error') && state.error && (
          <Alert variant="destructive" className="py-2">
            <AlertCircle className="h-3 w-3" />
            <AlertDescription className="text-xs break-all">{state.error}</AlertDescription>
          </Alert>
        )}

        <div className="flex gap-2">
          {isSyncing && (
            <Button variant="destructive" size="sm" onClick={onCancel}>
              <XCircle className="w-3 h-3 mr-1" /> Parar
            </Button>
          )}
          {canResume && (
            <Button variant="default" size="sm" onClick={onResume}>
              <PlayCircle className="w-3 h-3 mr-1" /> Retomar
            </Button>
          )}
          {!isSyncing && !canResume && (
            <Button variant="default" size="sm" onClick={onTrigger}>
              <RefreshCw className="w-3 h-3 mr-1" /> Iniciar
            </Button>
          )}
          {!isSyncing && state?.status === 'completed' && (
            <Button variant="outline" size="sm" onClick={onTrigger}>
              <RefreshCw className="w-3 h-3 mr-1" /> Nova
            </Button>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
