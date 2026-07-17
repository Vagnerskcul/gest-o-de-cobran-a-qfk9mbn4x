import { useState, useEffect, useCallback } from 'react'
import {
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Database,
  History,
  ShieldAlert,
  Zap,
  Loader2,
  Activity,
  XCircle,
  PlayCircle,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Progress } from '@/components/ui/progress'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { supabase } from '@/lib/supabase/client'
import { useSyncStore } from '@/stores/use-sync-store'

interface ImportRecord {
  id: string
  nome_arquivo: string
  tipo_operacao: string
  data_importacao: string
  quantidade_registros: number
  status_processamento: string
}

export function LegacySyncSection() {
  const {
    isSyncing,
    status,
    processedCount,
    totalCount,
    lastOffset,
    error,
    statusMessage,
    canResume,
    triggerSync,
    resumeSync,
    cancelActiveSync,
  } = useSyncStore()

  const [history, setHistory] = useState<ImportRecord[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true)
    const { data, error } = await supabase
      .from('historico_importacoes')
      .select('*')
      .order('data_importacao', { ascending: false })
      .limit(10)
    if (!error && data) setHistory(data as ImportRecord[])
    setLoadingHistory(false)
  }, [])

  useEffect(() => {
    fetchHistory()
  }, [fetchHistory])

  useEffect(() => {
    if (
      status === 'completed' ||
      status === 'failed' ||
      status === 'error' ||
      status === 'cancelled'
    )
      fetchHistory()
  }, [status, fetchHistory])

  const progressPct = totalCount > 0 ? Math.round((processedCount / totalCount) * 100) : 0

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="w-5 h-5 text-primary" />
            Sincronização de Dados
          </CardTitle>
          <CardDescription>
            Sincronize os débitos do sistema legado (tabela DEBITOSMESV) com processamento em
            segundo plano no servidor. Os dados são processados em lotes de 100 registros até
            concluir a importação total.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between bg-slate-50 border rounded-lg p-4 gap-4">
            <div className="flex items-center gap-3">
              <Activity
                className={`w-5 h-5 text-muted-foreground ${isSyncing ? 'animate-pulse' : ''}`}
              />
              <div>
                <p className="text-sm font-medium">
                  Endpoint: <code className="text-xs">api.v3rconsultoria.com.br/obter-dados</code>
                </p>
                <p className="text-xs text-muted-foreground">
                  Tabela origem: DEBITOSMESV • Upsert (ON CONFLICT DO UPDATE) • Lotes de 100
                  registros por processamento
                </p>
              </div>
            </div>
            <div className="flex flex-col md:flex-row gap-2 w-full md:w-auto">
              {isSyncing && (
                <Button
                  variant="destructive"
                  onClick={cancelActiveSync}
                  size="lg"
                  className="w-full md:w-auto animate-fade-in"
                >
                  <XCircle className="w-4 h-4 mr-2" />
                  Parar Sincronização
                </Button>
              )}
              {canResume && !isSyncing && (
                <Button
                  onClick={resumeSync}
                  size="lg"
                  variant="default"
                  className="w-full md:w-auto animate-fade-in"
                >
                  <PlayCircle className="w-4 h-4 mr-2" />
                  Retomar Sincronização
                </Button>
              )}
              <Button
                onClick={() => triggerSync()}
                disabled={isSyncing}
                size="lg"
                variant={canResume ? 'outline' : 'default'}
                className="w-full md:w-auto"
              >
                {isSyncing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                {isSyncing ? 'Sincronizando...' : 'Nova Sincronização'}
              </Button>
            </div>
          </div>

          {isSyncing && (
            <div className="space-y-3 animate-fade-in">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{statusMessage}</span>
                <span className="text-muted-foreground">
                  {totalCount > 0 ? `${progressPct}%` : 'Calculando total...'}
                </span>
              </div>
              <Progress value={progressPct} className="h-2" />
              <p className="text-sm text-muted-foreground">
                Registros processados: {processedCount}{' '}
                {totalCount > 0 ? `de ${totalCount}` : '...'}
              </p>
            </div>
          )}

          {canResume && !isSyncing && (
            <div className="space-y-3 animate-fade-in">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium text-amber-700">
                  Sincronização interrompida — pronto para retomar
                </span>
                <span className="text-muted-foreground">
                  {totalCount > 0 ? `${progressPct}%` : '—'}
                </span>
              </div>
              <Progress value={progressPct} className="h-2" />
              <p className="text-sm text-muted-foreground">
                Registros processados: {processedCount} {totalCount > 0 ? `de ${totalCount}` : ''}
                {lastOffset > 0 && ` • Último offset: ${lastOffset}`}
              </p>
            </div>
          )}

          <Alert className="bg-blue-50 text-blue-900 border-blue-200">
            <Zap className="h-4 w-4 text-blue-600" />
            <AlertTitle className="text-blue-800">Processamento em Segundo Plano</AlertTitle>
            <AlertDescription className="text-blue-700">
              A sincronização é executada no servidor via Edge Function. Você pode fechar o
              navegador ou navegar pelo sistema que a sincronização continuará em execução.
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

          {status === 'cancelled' && (
            <Alert className="bg-orange-50 text-orange-900 border-orange-200">
              <AlertCircle className="h-4 w-4 text-orange-600" />
              <AlertTitle className="text-orange-800">Sincronização Cancelada</AlertTitle>
              <AlertDescription className="text-orange-700">
                O processo foi interrompido pelo usuário. {processedCount} registros foram
                processados. Você pode retomar a sincronização a partir do ponto de parada.
              </AlertDescription>
            </Alert>
          )}

          {(status === 'failed' || status === 'error') && error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Erro na Sincronização</AlertTitle>
              <AlertDescription>
                <div className="break-all whitespace-pre-wrap">{error}</div>
                {processedCount > 0 && (
                  <div className="mt-2 pt-2 border-t border-destructive/20 text-sm font-medium">
                    Parou em {processedCount.toLocaleString('pt-BR')} registros
                    {lastOffset > 0 && ` (offset: ${lastOffset})`}. Clique em "Retomar
                    Sincronização" para continuar a partir deste ponto.
                  </div>
                )}
              </AlertDescription>
            </Alert>
          )}

          {status === 'completed' && !error && (
            <Alert className="bg-emerald-50 text-emerald-900 border-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertTitle className="text-emerald-800">Sincronização Concluída</AlertTitle>
              <AlertDescription className="text-emerald-700">
                {processedCount} registros processados com sucesso.
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <History className="w-5 h-5 text-muted-foreground" />
            Histórico de Importações
          </CardTitle>
          <CardDescription>Últimas 10 sincronizações realizadas.</CardDescription>
        </CardHeader>
        <CardContent>
          <ScrollArea className="h-[300px] border rounded-md">
            <Table>
              <TableHeader className="sticky top-0 bg-slate-50 z-10">
                <TableRow>
                  <TableHead>Arquivo</TableHead>
                  <TableHead>Operação</TableHead>
                  <TableHead>Registros</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Data</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loadingHistory ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      Carregando...
                    </TableCell>
                  </TableRow>
                ) : history.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center py-8 text-muted-foreground">
                      Nenhuma importação registrada.
                    </TableCell>
                  </TableRow>
                ) : (
                  history.map((item) => (
                    <TableRow key={item.id}>
                      <TableCell className="font-medium">{item.nome_arquivo}</TableCell>
                      <TableCell>{item.tipo_operacao}</TableCell>
                      <TableCell>
                        <Badge variant="secondary">{item.quantidade_registros}</Badge>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            item.status_processamento === 'Concluído' ? 'default' : 'destructive'
                          }
                        >
                          {item.status_processamento}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {new Date(item.data_importacao).toLocaleString('pt-BR')}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </ScrollArea>
        </CardContent>
      </Card>
    </div>
  )
}
