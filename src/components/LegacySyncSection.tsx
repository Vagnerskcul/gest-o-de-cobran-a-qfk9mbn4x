import { useState, useEffect, useCallback } from 'react'
import {
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Database,
  History,
  ShieldAlert,
  RotateCcw,
  Zap,
  Loader2,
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
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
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
    currentBatch,
    totalBatches,
    processedCount,
    totalCount,
    error,
    resetPerformed,
    statusMessage,
    startSync,
  } = useSyncStore()

  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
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
    if (status === 'completed' || status === 'error') fetchHistory()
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
            Sincronize os débitos do sistema legado (tabela DEBITOSMESV) em lotes de 50 registros,
            com processamento em segundo plano.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between bg-slate-50 border rounded-lg p-4 gap-4">
            <div className="flex items-center gap-3">
              <RefreshCw
                className={`w-5 h-5 text-muted-foreground ${isSyncing ? 'animate-spin' : ''}`}
              />
              <div>
                <p className="text-sm font-medium">
                  Endpoint: <code className="text-xs">api.v3rconsultoria.com.br/obter-debitos</code>
                </p>
                <p className="text-xs text-muted-foreground">
                  Tabela origem: DEBITOSMESV • Lotes de 50 registros • Processamento em segundo
                  plano
                </p>
              </div>
            </div>
            <div className="flex gap-2 w-full md:w-auto">
              <Button
                onClick={() => startSync(false)}
                disabled={isSyncing}
                variant="outline"
                className="flex-1 md:flex-none"
              >
                {isSyncing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                Sincronizar
              </Button>
              <Button
                onClick={() => setResetConfirmOpen(true)}
                disabled={isSyncing}
                className="flex-1 md:flex-none bg-amber-600 hover:bg-amber-700"
              >
                {isSyncing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4 mr-2" />
                )}
                Resetar e Sincronizar
              </Button>
            </div>
          </div>

          {isSyncing && (
            <div className="space-y-3 animate-fade-in">
              <div className="flex items-center justify-between text-sm">
                <span className="font-medium">{statusMessage}</span>
                <span className="text-muted-foreground">{progressPct}%</span>
              </div>
              <Progress value={progressPct} className="h-2" />
              <p className="text-sm text-muted-foreground">
                Processando lote {currentBatch} de {totalBatches || '...'} • Registros inseridos:{' '}
                {processedCount} de {totalCount || '...'}
              </p>
            </div>
          )}

          <Alert className="bg-amber-50 text-amber-900 border-amber-200">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <AlertTitle className="text-amber-800">Atenção: Dependência Externa</AlertTitle>
            <AlertDescription className="text-amber-700">
              Certifique-se de que o IP do servidor está na lista de permissões do firewall MySQL do
              parceiro.
            </AlertDescription>
          </Alert>

          <Alert className="bg-blue-50 text-blue-900 border-blue-200">
            <Zap className="h-4 w-4 text-blue-600" />
            <AlertTitle className="text-blue-800">Processamento em Lotes</AlertTitle>
            <AlertDescription className="text-blue-700">
              A sincronização processa os dados em lotes de 50 registros para evitar timeouts e
              otimizar o desempenho. Você pode navegar pelo sistema enquanto a sincronização ocorre
              em segundo plano.
            </AlertDescription>
          </Alert>

          {error && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Erro na Sincronização</AlertTitle>
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          {status === 'completed' && !error && (
            <Alert className="bg-emerald-50 text-emerald-900 border-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertTitle className="text-emerald-800">
                {resetPerformed ? 'Reset e Sincronização Concluídos' : 'Sincronização Concluída'}
              </AlertTitle>
              <AlertDescription className="text-emerald-700">
                <p>Sync completed successfully: {processedCount} registros processados.</p>
                {resetPerformed && (
                  <p className="text-xs font-medium mt-1">
                    Os dados anteriores foram limpos antes da sincronização.
                  </p>
                )}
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

      <Dialog open={resetConfirmOpen} onOpenChange={setResetConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Confirmar Reset e Sincronização</DialogTitle>
            <DialogDescription>
              Esta operação irá apagar TODOS os dados existentes de débitos, carteiras, baixas,
              ocorrências e ações, e então sincronizar os dados atualizados da tabela DEBITOSMESV em
              lotes de 50 registros. Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button
              onClick={() => {
                setResetConfirmOpen(false)
                startSync(true)
              }}
              className="bg-amber-600 hover:bg-amber-700"
            >
              <RotateCcw className="w-4 h-4 mr-2" />
              Confirmar Reset e Sincronizar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
