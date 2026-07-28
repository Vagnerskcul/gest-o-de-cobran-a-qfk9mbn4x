import { useState, useEffect, useRef } from 'react'
import { Database, Zap, ShieldAlert, RefreshCw } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { useSyncStore } from '@/stores/use-sync-store'
import { TableSyncCard } from '@/components/TableSyncCard'
import { SyncHistoryCard } from '@/components/SyncHistoryCard'

const TABLE_OPTIONS: { value: string; label: string; available: boolean }[] = [
  { value: 'DEBITOSMESV', label: 'Débitos (DEBITOSMESV)', available: true },
  { value: 'FISICO3', label: 'Fisico (FISICO3)', available: true },
  { value: 'GUIAS', label: 'Guias', available: true },
  { value: 'IMOVEIS', label: 'Imóveis', available: true },
  { value: 'CONTRIBUINTES', label: 'Contribuintes', available: true },
  { value: 'FISICOOUTROS', label: 'Fisico Outros', available: true },
  { value: 'CCM', label: 'CCM (em breve)', available: false },
  { value: 'CCMSOCIOS', label: 'CCM Sócios (em breve)', available: false },
]

export function LegacySyncSection() {
  const { syncStates, triggerSync, resumeSync, cancelSync } = useSyncStore()
  const [selectedTables, setSelectedTables] = useState<string[]>(['DEBITOSMESV'])
  const [historyRefreshKey, setHistoryRefreshKey] = useState(0)
  const prevStatusesRef = useRef<Record<string, string>>({})

  useEffect(() => {
    let shouldRefresh = false
    for (const [table, state] of Object.entries(syncStates)) {
      const prevStatus = prevStatusesRef.current[table]
      if (
        prevStatus !== state.status &&
        ['completed', 'failed', 'error', 'cancelled'].includes(state.status)
      ) {
        shouldRefresh = true
      }
      prevStatusesRef.current[table] = state.status
    }
    if (shouldRefresh) {
      setHistoryRefreshKey((k) => k + 1)
    }
  }, [syncStates])

  const handleToggleTable = (table: string) => {
    setSelectedTables((prev) =>
      prev.includes(table) ? prev.filter((t) => t !== table) : [...prev, table],
    )
  }

  const handleSyncSelected = async () => {
    const tablesToSync = selectedTables.filter((t) => {
      const opt = TABLE_OPTIONS.find((o) => o.value === t)
      return opt?.available && !syncStates[t]?.isSyncing
    })
    await Promise.all(tablesToSync.map((t) => triggerSync(t)))
  }

  const allSyncing = selectedTables.every((t) => syncStates[t]?.isSyncing)

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="w-5 h-5 text-primary" />
            Sincronização de Dados
          </CardTitle>
          <CardDescription>
            Selecione uma ou mais tabelas para sincronizar com o sistema legado. Cada tabela é
            processada independentemente em segundo plano.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 p-4 bg-slate-50 border rounded-lg">
            {TABLE_OPTIONS.map((opt) => (
              <div key={opt.value} className="flex items-center space-x-2">
                <Checkbox
                  id={`table-${opt.value}`}
                  checked={selectedTables.includes(opt.value)}
                  onCheckedChange={() => opt.available && handleToggleTable(opt.value)}
                  disabled={!opt.available}
                />
                <Label
                  htmlFor={`table-${opt.value}`}
                  className={`text-sm cursor-pointer ${!opt.available ? 'text-muted-foreground' : ''}`}
                >
                  {opt.label}
                </Label>
              </div>
            ))}
          </div>

          <Button
            onClick={handleSyncSelected}
            disabled={allSyncing || selectedTables.length === 0}
            size="lg"
          >
            <RefreshCw className="w-4 h-4 mr-2" />
            Sincronizar Selecionadas
          </Button>

          {Object.keys(syncStates).length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {Object.entries(syncStates).map(([table, state]) => {
                const opt = TABLE_OPTIONS.find((o) => o.value === table)
                return (
                  <TableSyncCard
                    key={table}
                    table={table}
                    label={opt?.label ?? table}
                    state={state}
                    onTrigger={() => triggerSync(table)}
                    onResume={() => resumeSync(table)}
                    onCancel={() => cancelSync(table)}
                  />
                )
              })}
            </div>
          )}

          <Alert className="bg-blue-50 text-blue-900 border-blue-200">
            <Zap className="h-4 w-4 text-blue-600" />
            <AlertTitle className="text-blue-800">Processamento em Segundo Plano</AlertTitle>
            <AlertDescription className="text-blue-700">
              Cada sincronização é executada no servidor via Edge Function. Você pode fechar o
              navegador que as sincronizações continuarão em execução independentemente.
            </AlertDescription>
          </Alert>

          <Alert className="bg-amber-50 text-amber-900 border-amber-200">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <AlertTitle className="text-amber-800">Atenção: Dependência Externa</AlertTitle>
            <AlertDescription className="text-amber-700">
              Certifique-se de que o IP do servidor está na lista de permissões do firewall MySQL do
              parceiro.
            </AlertDescription>
          </Alert>
        </CardContent>
      </Card>

      <SyncHistoryCard refreshKey={historyRefreshKey} />
    </div>
  )
}
