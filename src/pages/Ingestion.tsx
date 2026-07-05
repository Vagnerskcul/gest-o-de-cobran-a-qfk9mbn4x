import { useState } from 'react'
import {
  Database,
  Play,
  Loader2,
  Server,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { ScrollArea, ScrollBar } from '@/components/ui/scroll-area'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { LegacySyncSection } from '@/components/LegacySyncSection'

interface SchemaColumn {
  Field: string
  Type: string
  Null: string
  Key: string
  Default: any
  Extra: string
}

export default function Ingestion() {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<{ schema: SchemaColumn[]; data: any[] } | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const testConnection = async () => {
    setLoading(true)
    setErrorMsg(null)
    setResult(null)

    try {
      const { data, error } = await supabase.functions.invoke('test-legacy-connection', {
        method: 'POST',
      })

      if (error) {
        throw new Error(error.message || 'Erro ao invocar a função')
      }

      if (!data?.success) {
        throw new Error(data?.error || 'Erro desconhecido ao conectar')
      }

      setResult({
        schema: data.schema || [],
        data: data.data || [],
      })
      toast.success('Conexão estabelecida com sucesso!')
    } catch (err: any) {
      setErrorMsg(err.message)
      toast.error('Falha na conexão com o banco legado')
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="p-6 max-w-6xl mx-auto w-full flex flex-col min-h-[80vh] space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <Database className="w-8 h-8 text-primary" />
          Integração Legado
        </h1>
        <p className="text-muted-foreground">
          Dashboard de diagnóstico para conexão e sincronização com o banco de dados MySQL legado.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="w-5 h-5 text-muted-foreground" />
            Status da Conexão
          </CardTitle>
          <CardDescription>
            Realize um teste de ping e obtenha a estrutura da tabela <code>DEBITOSMESV</code> para
            validar a ponte de dados.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between bg-slate-50 border rounded-lg p-4 gap-4">
            <div className="flex items-center gap-4">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-slate-500">Host (Destino)</span>
                <span className="font-semibold text-slate-900">177.70.6.180:3306</span>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300" />
              <div className="flex flex-col">
                <span className="text-sm font-medium text-slate-500">Database</span>
                <span className="font-semibold text-slate-900">pcprojet_bispd</span>
              </div>
            </div>

            <Button
              onClick={testConnection}
              disabled={loading}
              size="lg"
              className="w-full md:w-auto"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              {loading ? 'Conectando...' : 'Testar Conexão'}
            </Button>
          </div>

          {errorMsg && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>Erro de Conexão</AlertTitle>
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          )}

          {result && (
            <Alert className="bg-emerald-50 text-emerald-900 border-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertTitle className="text-emerald-800">Conexão bem sucedida</AlertTitle>
              <AlertDescription className="text-emerald-700">
                O banco de dados respondeu ao ping. Foram encontrados {result.data.length} registros
                (limite de amostra) e {result.schema.length} colunas mapeadas na tabela DEBITOSMESV.
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <LegacySyncSection />

      {result && (
        <Tabs defaultValue="schema" className="w-full">
          <TabsList className="grid w-full max-w-[400px] grid-cols-2 mb-4">
            <TabsTrigger value="schema">Schema da Tabela</TabsTrigger>
            <TabsTrigger value="data">Preview de Dados (Top 100)</TabsTrigger>
          </TabsList>

          <TabsContent value="schema">
            <Card>
              <CardHeader>
                <CardTitle>Estrutura da Tabela DEBITOSMESV</CardTitle>
                <CardDescription>
                  Mapeamento de colunas retornadas do comando DESCRIBE para verificação de tipos.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[450px] border rounded-md relative">
                  <Table>
                    <TableHeader className="sticky top-0 bg-slate-50 z-10 shadow-sm">
                      <TableRow>
                        <TableHead>Field</TableHead>
                        <TableHead>Type</TableHead>
                        <TableHead>Null</TableHead>
                        <TableHead>Key</TableHead>
                        <TableHead>Default</TableHead>
                        <TableHead>Extra</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.schema.map((col, idx) => (
                        <TableRow key={idx}>
                          <TableCell className="font-medium">{col.Field}</TableCell>
                          <TableCell>
                            <Badge variant="outline" className="font-mono">
                              {col.Type}
                            </Badge>
                          </TableCell>
                          <TableCell>{col.Null}</TableCell>
                          <TableCell>{col.Key}</TableCell>
                          <TableCell>
                            {col.Default !== null ? (
                              String(col.Default)
                            ) : (
                              <span className="text-muted-foreground italic">null</span>
                            )}
                          </TableCell>
                          <TableCell>{col.Extra}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  <ScrollBar orientation="horizontal" />
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="data">
            <Card>
              <CardHeader>
                <CardTitle>Amostra de Dados</CardTitle>
                <CardDescription>
                  Primeiros 100 registros da tabela DEBITOSMESV extraídos para validação de
                  conteúdo.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <ScrollArea className="h-[550px] border rounded-md relative">
                  <Table>
                    <TableHeader className="sticky top-0 bg-slate-50 z-10 shadow-sm">
                      <TableRow>
                        {result.schema.map((col, idx) => (
                          <TableHead key={idx} className="whitespace-nowrap">
                            {col.Field}
                          </TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.data.length === 0 ? (
                        <TableRow>
                          <TableCell
                            colSpan={result.schema.length}
                            className="text-center py-8 text-muted-foreground"
                          >
                            Nenhum registro encontrado na tabela DEBITOSMESV.
                          </TableCell>
                        </TableRow>
                      ) : (
                        result.data.map((row, rIdx) => (
                          <TableRow key={rIdx}>
                            {result.schema.map((col, cIdx) => (
                              <TableCell
                                key={cIdx}
                                className="whitespace-nowrap max-w-[250px] truncate"
                              >
                                {row[col.Field] !== null && row[col.Field] !== undefined ? (
                                  String(row[col.Field])
                                ) : (
                                  <span className="text-muted-foreground italic text-xs">null</span>
                                )}
                              </TableCell>
                            ))}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                  <ScrollBar orientation="horizontal" />
                </ScrollArea>
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      )}
    </div>
  )
}
