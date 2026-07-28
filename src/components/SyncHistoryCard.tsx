import { useState, useEffect, useCallback } from 'react'
import { History } from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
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
import { supabase } from '@/lib/supabase/client'

interface ImportRecord {
  id: string
  nome_arquivo: string
  tipo_operacao: string
  data_importacao: string
  quantidade_registros: number
  status_processamento: string
}

export function SyncHistoryCard({ refreshKey }: { refreshKey: number }) {
  const [history, setHistory] = useState<ImportRecord[]>([])
  const [loading, setLoading] = useState(true)

  const fetchHistory = useCallback(async () => {
    setLoading(true)
    const { data } = await supabase
      .from('historico_importacoes')
      .select('*')
      .order('data_importacao', { ascending: false })
      .limit(10)
    if (data) setHistory(data as ImportRecord[])
    setLoading(false)
  }, [])

  useEffect(() => {
    fetchHistory()
  }, [fetchHistory, refreshKey])

  return (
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
              {loading ? (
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
                    <TableCell className="font-medium text-sm">{item.nome_arquivo}</TableCell>
                    <TableCell className="text-sm">{item.tipo_operacao}</TableCell>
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
  )
}
