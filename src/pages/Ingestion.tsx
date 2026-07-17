import { useState, useMemo } from 'react'
import {
  Database,
  Play,
  Loader2,
  Server,
  AlertCircle,
  CheckCircle2,
  ArrowRight,
  Inbox,
  Eye,
} from 'lucide-react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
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

interface LegacyRow {
  [key: string]: any
}

const PRIORITY_COLUMNS = [
  'IDPARCELA',
  'IdParcela',
  'IDGUIA',
  'IdGuia',
  'DOCTO',
  'EXERCICIO',
  'ExercicioLancto',
  'VLRORIGINAL',
  'ORIGINAL',
  'VlrOriginal',
  'CORRECAO',
  'JUROS',
  'MULTA',
  'HONORARIOS',
  'DESCONTO',
  'TOTAL',
  'VLRPARCELA',
  'VlrParcela',
  'VENCTO',
  'Vencto',
  'IDDEVEDOR',
  'IdDevedor',
  'IDORIGEM',
  'IdOrigem',
  'STATUS',
  'status',
]

const COLUMN_LABELS: Record<string, string> = {
  IDPARCELA: 'IdParcela',
  IDGUIA: 'IdGuia',
  DOCTO: 'CodTributo (DOCTO)',
  EXERCICIO: 'ExercicioLancto',
  VLRORIGINAL: 'VlrOriginal',
  ORIGINAL: 'VlrOriginal (ORIGINAL)',
  VLRPARCELA: 'VlrParcela',
  VENCTO: 'Vencto',
  IDDEVEDOR: 'IdDevedor',
  IDORIGEM: 'IdOrigem',
  STATUS: 'status',
  SETORORIGEM: 'SetorOrigem',
  SETORDEVEDOR: 'SetorDevedor',
  VLRJUROS: 'VlrJuros',
  JUROS: 'VlrJuros (JUROS)',
  VLRMULTA: 'VlrMulta',
  MULTA: 'VlrMulta (MULTA)',
  VLRTOTALGUIA: 'VlrTotalGuia',
  TOTAL: 'VlrTotalGuia (TOTAL)',
  VLRCORRECAO: 'VlrCorrecao',
  CORRECAO: 'VlrCorrecao (CORRECAO)',
  VLRHONORARIOS: 'VlrHonorarios',
  HONORARIOS: 'VlrHonorarios (HONORARIOS)',
  DESCONTO: 'Desconto',
  DTCORRECAO: 'DtCorrecao',
}

function formatCurrency(value: any): string | null {
  if (value === null || value === undefined || value === '') return null
  const num = Number(value)
  if (isNaN(num)) return null
  return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(num)
}

function formatDate(value: any): string | null {
  if (!value) return null
  const str = String(value).trim()
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    const [y, m, d] = str.split('T')[0].split('-')
    return `${d}/${m}/${y}`
  }
  const brMatch = str.match(/^(\d{2})\/(\d{2})\/(\d{4})$/)
  if (brMatch) return str
  return str
}

export default function Ingestion() {
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<LegacyRow[] | null>(null)
  const [sourceTotal, setSourceTotal] = useState<number | null>(null)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [errorCode, setErrorCode] = useState<number | null>(null)
  const [rawErrorResponse, setRawErrorResponse] = useState<string | null>(null)
  const [connectionStatus, setConnectionStatus] = useState<
    'idle' | 'success' | 'error' | 'unavailable'
  >('idle')

  const columns = useMemo<string[]>(() => {
    if (!result || result.length === 0) return []
    const allKeys = Object.keys(result[0])
    const priority = PRIORITY_COLUMNS.filter((k) => allKeys.includes(k))
    const rest = allKeys.filter((k) => !PRIORITY_COLUMNS.includes(k))
    return [...priority, ...rest]
  }, [result])

  const testConnection = async () => {
    setLoading(true)
    setErrorMsg(null)
    setResult(null)
    setSourceTotal(null)
    setErrorCode(null)
    setRawErrorResponse(null)
    setConnectionStatus('idle')

    try {
      const { data, error } = await supabase.functions.invoke('test-legacy-connection', {
        method: 'POST',
      })

      if (error) {
        const invokeErr = error as any
        let detailMsg = invokeErr?.message || 'Falha ao enviar requisição para a Edge Function'
        if (invokeErr?.context?.details) {
          detailMsg = invokeErr.context.details
        }
        setErrorCode(invokeErr?.context?.statusCode || 500)
        setErrorMsg(detailMsg)
        setConnectionStatus('error')
        toast.error('Erro de Conexão', { description: detailMsg })
        return
      }

      if (!data?.success) {
        const code = data?.statusCode || 500
        setErrorCode(code)

        if (code === 503) {
          setConnectionStatus('unavailable')
        } else {
          setConnectionStatus('error')
        }

        const baseError = data?.error || `A Edge Function retornou um erro ${code}`
        const detailStr = data?.details
          ? data.isMysqlError
            ? `Erro no MySQL: ${data.details}`
            : data.details
          : null
        const fullMsg = detailStr ? `${baseError}\n\nDetalhes: ${detailStr}` : baseError
        setErrorMsg(fullMsg)
        setRawErrorResponse(detailStr || baseError)
        toast.error(code === 503 ? 'Ponte Indisponível' : 'Erro na Sincronização', {
          description: detailStr || baseError,
        })
        return
      }

      const records: LegacyRow[] = data.data || []
      setResult(records)
      setSourceTotal(data.sourceTotal ?? records.length)
      setConnectionStatus('success')
      toast.success('Conexão estabelecida com sucesso!')
    } catch (err: any) {
      const message = err?.message || 'Erro desconhecido'
      setErrorMsg(message)
      setConnectionStatus('error')
      toast.error('Erro inesperado', { description: message })
    } finally {
      setLoading(false)
    }
  }

  const renderCellValue = (col: string, value: any) => {
    if (value === null || value === undefined) {
      return <span className="text-muted-foreground italic text-xs">null</span>
    }

    const upperCol = col.toUpperCase()
    if (
      upperCol.includes('VLR') ||
      [
        'DESCONTO',
        'ORIGINAL',
        'CORRECAO',
        'JUROS',
        'MULTA',
        'HONORARIOS',
        'TOTAL',
        'VLRTOTALGUIA',
      ].includes(upperCol)
    ) {
      const formatted = formatCurrency(value)
      if (formatted) {
        return <span className="font-mono text-xs">{formatted}</span>
      }
    }

    if (upperCol === 'VENCTO' || upperCol === 'DTCORRECAO') {
      const formatted = formatDate(value)
      if (formatted) {
        return <span className="font-mono text-xs">{formatted}</span>
      }
    }

    const str = String(value)
    if (str.length > 80) {
      return <span title={str}>{str.slice(0, 80)}…</span>
    }
    return str
  }

  const getColumnLabel = (col: string): string => {
    return COLUMN_LABELS[col] || COLUMN_LABELS[col.toUpperCase()] || col
  }

  return (
    <div className="p-6 max-w-6xl mx-auto w-full flex flex-col min-h-[80vh] space-y-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-3xl font-bold tracking-tight text-foreground flex items-center gap-2">
          <Database className="w-8 h-8 text-primary" />
          Integração Legado
        </h1>
        <p className="text-muted-foreground">
          Dashboard de diagnóstico para conexão e sincronização com o banco de dados MySQL legado
          (tabela DEBITOSMESV — formato baseado em parcelas). A sincronização processa todos os
          registros em lotes de 100, com acompanhamento em tempo real do progresso.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Server className="w-5 h-5 text-muted-foreground" />
            Status da Conexão
          </CardTitle>
          <CardDescription>
            Realize um teste de conexão e obtenha os primeiros 100 registros da tabela{' '}
            <code>DEBITOSMESV</code> para validar a ponte de dados (somente leitura — não grava no
            banco).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex flex-col md:flex-row md:items-center justify-between bg-slate-50 border rounded-lg p-4 gap-4">
            <div className="flex items-center gap-4">
              <div className="flex flex-col">
                <span className="text-sm font-medium text-slate-500">Host (Destino)</span>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-slate-900">177.70.6.180:3306</span>
                  {connectionStatus === 'unavailable' && (
                    <Badge variant="destructive" className="ml-2 bg-red-600 hover:bg-red-700">
                      Ponte Indisponível
                    </Badge>
                  )}
                  {connectionStatus === 'error' && (
                    <Badge variant="destructive" className="ml-2">
                      Falha
                    </Badge>
                  )}
                  {connectionStatus === 'success' && (
                    <Badge variant="default" className="ml-2 bg-emerald-600 hover:bg-emerald-700">
                      Conectado
                    </Badge>
                  )}
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300" />
              <div className="flex flex-col">
                <span className="text-sm font-medium text-slate-500">Database</span>
                <span className="font-semibold text-slate-900">pcprojet_bispd</span>
              </div>
              <ArrowRight className="w-4 h-4 text-slate-300" />
              <div className="flex flex-col">
                <span className="text-sm font-medium text-slate-500">Tabela</span>
                <span className="font-semibold text-slate-900">DEBITOSMESV</span>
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
              {loading ? 'Buscando dados...' : 'Testar Conexão'}
            </Button>
          </div>

          {errorMsg && (
            <Alert variant="destructive">
              <AlertCircle className="h-4 w-4" />
              <AlertTitle>
                {errorCode ? `Erro na Sincronização (Código ${errorCode})` : 'Erro de Conexão'}
              </AlertTitle>
              <AlertDescription>
                <pre className="whitespace-pre-wrap break-words text-sm font-mono">{errorMsg}</pre>
                {rawErrorResponse && errorCode && (
                  <div className="mt-3 pt-3 border-t border-destructive/20">
                    <p className="text-xs font-semibold mb-1">Resposta técnica do servidor:</p>
                    <pre className="whitespace-pre-wrap break-words text-xs font-mono bg-destructive/5 rounded p-2 max-h-32 overflow-auto">
                      {rawErrorResponse}
                    </pre>
                  </div>
                )}
              </AlertDescription>
            </Alert>
          )}

          {result && (
            <Alert className="bg-emerald-50 text-emerald-900 border-emerald-200">
              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              <AlertTitle className="text-emerald-800">Conexão bem sucedida</AlertTitle>
              <AlertDescription className="text-emerald-700">
                {result.length > 0
                  ? `O banco de dados respondeu com sucesso. Foram encontrados ${result.length} registros (de um total de ${sourceTotal ?? result.length} na origem) na tabela DEBITOSMESV.`
                  : 'Conexão ok, mas nenhum dado foi retornado da tabela DEBITOSMESV.'}
              </AlertDescription>
            </Alert>
          )}
        </CardContent>
      </Card>

      <LegacySyncSection />

      {result && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Eye className="w-5 h-5 text-primary" />
              Preview de Dados — Tabela DEBITOSMESV
            </CardTitle>
            <CardDescription>
              {result.length > 0
                ? `${result.length} registros retornados. ${columns.length} colunas detectadas. Campos mapeados para a tabela Debitos destacados primeiro.`
                : 'Nenhum registro retornado.'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            {result.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <Inbox className="w-12 h-12 text-muted-foreground/50" />
                <p className="text-muted-foreground text-sm">
                  Conexão ok, mas nenhum dado foi retornado da tabela DEBITOSMESV.
                </p>
              </div>
            ) : (
              <ScrollArea className="h-[550px] border rounded-md relative">
                <Table>
                  <TableHeader className="sticky top-0 bg-slate-50 z-10 shadow-sm">
                    <TableRow>
                      {columns.map((col) => {
                        const isPriority = PRIORITY_COLUMNS.includes(col)
                        return (
                          <TableHead
                            key={col}
                            className={`whitespace-nowrap ${isPriority ? 'font-bold text-primary' : ''}`}
                          >
                            {getColumnLabel(col)}
                          </TableHead>
                        )
                      })}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {result.map((row, rIdx) => (
                      <TableRow key={rIdx}>
                        {columns.map((col) => (
                          <TableCell key={col} className="whitespace-nowrap max-w-[250px] truncate">
                            {renderCellValue(col, row[col])}
                          </TableCell>
                        ))}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                <ScrollBar orientation="horizontal" />
              </ScrollArea>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  )
}
