import { useState, useEffect, useCallback } from 'react'
import {
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
  History,
  ShieldAlert,
  RotateCcw,
  Zap,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { ScrollArea } from '@/components/ui/scroll-area'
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
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/use-auth'
import { syncLegacyData, recordImportHistory } from '@/services/sync-legacy'

interface ImportRecord {
  id: string
  nome_arquivo: string
  tipo_operacao: string
  data_importacao: string
  quantidade_registros: number
  status_processamento: string
}

export function LegacySyncSection() {
  const { user } = useAuth()
  const [syncing, setSyncing] = useState(false)
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false)
  const [syncResult, setSyncResult] = useState<{
    imported: number
    total?: number
    guias?: number
    tributos?: number
    reset_performed?: boolean
  } | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const [history, setHistory] = useState<ImportRecord[]>([])
  const [loadingHistory, setLoadingHistory] = useState(true)

  const fetchHistory = useCallback(async () => {
    setLoadingHistory(true)
    const { data, error } = await supabase
      .from('historico_importacoes')
      .select('*')
      .order('data_importacao', { ascending: false })
      .limit(10)

    if (!error && data) {
      setHistory(data as ImportRecord[])
    }
    setLoadingHistory(false)
  }, [])

  useEffect(() => {
    fetchHistory()
  }, [fetchHistory])

  const handleSync = async (reset: boolean) => {
    setSyncing(true)
    setSyncError(null)
    setSyncResult(null)
    setResetConfirmOpen(false)

    try {
      const result = await syncLegacyData({ reset })

      if (!result.success) {
        throw new Error(result.error || 'Erro desconhecido na sincronização')
      }

      setSyncResult({
        imported: result.imported,
        total: result.total,
        guias: result.guias,
        tributos: result.tributos,
        reset_performed: result.reset_performed,
      })

      const statusLabel = result.reset_performed
        ? `Reset e Sync concluído - ${result.imported} registros`
        : `${result.imported} registros sincronizados`

      await recordImportHistory(user?.id, result.imported, 'Concluído')

      toast.success(statusLabel)
      fetchHistory()
    } catch (err: any) {
      setSyncError(err.message)
      await recordImportHistory(user?.id, 0, `Erro: ${err.message}`)
      toast.error('Falha na sincronização com o legado')
    } finally {
      setSyncing(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="w-5 h-5 text-primary" />
            Sincronização de Dados
          </CardTitle>
          <CardDescription>
            Sincronize os débitos do sistema legado (tabela DEBITOSMESV) para o banco de dados
            local, no novo formato baseado em parcelas.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between bg-slate-50 border rounded-lg p-4 gap-4">
            <div className="flex items-center gap-3">
              <RefreshCw
                className={`w-5 h-5 text-muted-foreground ${syncing ? 'animate-spin' : ''}`}
              />
              <div>
                <p className="text-sm font-medium">
                  Endpoint: <code className="text-xs">api.v3rconsultoria.com.br/obter-debitos</code>
                </p>
                <p className="text-xs text-muted-foreground">
                  Tabela origem: DEBITOSMESV • Autenticação via X-Auth-Token (BRIDGE_API_KEY)
                </p>
              </div>
            </div>
            <div className="flex gap-2 w-full md:w-auto">
              <Button
                onClick={() => handleSync(false)}
                disabled={syncing}
                variant="outline"
                className="flex-1 md:flex-none"
              >
                {syncing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RefreshCw className="w-4 h-4 mr-2" />
                )}
                Sincronizar
              </Button>
              <Button
                onClick={() => setResetConfirmOpen(true)}
                disabled={syncing}
                className="flex-1 md:flex-none bg-amber-600 hover:bg-amber-700"
              >
                {syncing ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <RotateCcw className="w-4 h-4 mr-2" />
                )}
                Resetar e Sincronizar
              </Button>
            </div>
          </div>

          <Alert className="bg-amber-50 text-amber-900 border-amber-200">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <AlertTitle className="text-amber-800">Atenção: Dependência Externa</AlertTitle>
            <AlertDescription className="text-amber-700">
              Certifique-se de que o IP do servidor está na lista de permissões do firewall MySQL do
              parceiro para permitir a busca de dados da tabela DEBITOSMESV.
            </AlertDescription>
          </Alert>

          <Alert className="bg-blue-50 text-blue-900 border-blue-200">
            <Zap className="h-4 w-4 text-blue-600" />
            <AlertTitle className="text-blue-800">Novo Formato: Parcelas</AlertTitle>
            <AlertDescription className="text-blue-700">
              A sincronização agora utiliza o formato baseado em parcelas individuais. Cada registro
              de DEBITOSMESV é mapeado para uma parcela (IdParcela) vinculada a uma Guia (IdGuia). O
              tributo é identificado automaticamente pelo campo DOCTO.
            </AlertDescription>
          </Alert>

          {syncError && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Erro na Sincronização</AlertTitle>
              <AlertDescription>{syncError}</AlertDescription>
            </Alert>
          )}

          {syncResult && (
            <Alert className="bg-emerald-50 text-emerald-900 border-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertTitle className="text-emerald-800">
                {syncResult.reset_performed
                  ? 'Reset e Sincronização Concluídos'
                  : 'Sincronização Concluída'}
              </AlertTitle>
              <AlertDescription className="text-emerald-700">
                <div className="space-y-1">
                  <p>
                    {syncResult.imported} parcelas foram importadas com sucesso
                    {syncResult.total ? ` de um total de ${syncResult.total} registros.` : '.'}
                  </p>
                  {syncResult.reset_performed && (
                    <p className="text-xs font-medium">
                      Os dados anteriores foram limpos antes da sincronização.
                    </p>
                  )}
                  {syncResult.guias !== undefined && (
                    <p className="text-xs">
                      Guias: {syncResult.guias} • Tributos: {syncResult.tributos ?? 0}
                    </p>
                  )}
                </div>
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
              ocorrências e ações, e então sincronizar os dados atualizados da tabela DEBITOSMESV.
              Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetConfirmOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={() => handleSync(true)} className="bg-amber-600 hover:bg-amber-700">
              <RotateCcw className="w-4 h-4 mr-2" />
              Confirmar Reset e Sincronizar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
