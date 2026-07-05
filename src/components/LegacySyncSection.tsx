import { useState, useEffect, useCallback } from 'react'
import {
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Database,
  History,
  ShieldAlert,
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
  const [syncResult, setSyncResult] = useState<{ imported: number; total?: number } | null>(null)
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

  const handleSync = async () => {
    setSyncing(true)
    setSyncError(null)
    setSyncResult(null)

    try {
      const result = await syncLegacyData()

      if (!result.success) {
        throw new Error(result.error || 'Erro desconhecido na sincronização')
      }

      setSyncResult({ imported: result.imported, total: result.total })

      await recordImportHistory(user?.id, result.imported, 'Concluído')

      toast.success(`${result.imported} registros sincronizados com sucesso!`)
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
            Inicie a sincronização completa dos débitos do sistema legado (DEBITOSMESV) para o banco
            de dados local.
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
                  Autenticação via X-Auth-Token (BRIDGE_API_KEY)
                </p>
              </div>
            </div>
            <Button onClick={handleSync} disabled={syncing} size="lg" className="w-full md:w-auto">
              {syncing ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <RefreshCw className="w-4 h-4 mr-2" />
              )}
              {syncing ? 'Sincronizando...' : 'Sincronizar Dados do Legado'}
            </Button>
          </div>

          <Alert className="bg-amber-50 text-amber-900 border-amber-200">
            <ShieldAlert className="h-4 w-4 text-amber-600" />
            <AlertTitle className="text-amber-800">Atenção: Dependência Externa</AlertTitle>
            <AlertDescription className="text-amber-700">
              Certifique-se de que o IP do servidor Hostinger (154.56.40.125) está na lista de
              permissões do firewall MySQL do parceiro para permitir a busca de dados.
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
              <AlertTitle className="text-emerald-800">Sincronização Concluída</AlertTitle>
              <AlertDescription className="text-emerald-700">
                {syncResult.imported} registros foram importados com sucesso
                {syncResult.total ? ` de um total de ${syncResult.total} registros.` : '.'}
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
