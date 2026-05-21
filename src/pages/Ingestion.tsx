import { useState, useRef, useEffect } from 'react'
import { UploadCloud, FileSpreadsheet, CheckCircle2, Loader2, AlertCircle } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase/client'
import { format } from 'date-fns'

interface ImportHistory {
  id: string
  name: string
  date: string
  count: number
  type: string
  status: 'Concluído' | 'Erro' | 'Processando'
}

const parseCSV = async (file: File) => {
  const text = await file.text()
  const delimiter = text.includes(';') ? ';' : ','
  const rows = text
    .split('\n')
    .filter((r) => r.trim())
    .map((r) => r.split(delimiter).map((c) => c.trim().replace(/^"|"$/g, '')))
  const headers = rows[0] || []
  const hMap: Record<string, number> = {}
  headers.forEach((h, i) => {
    hMap[h.toLowerCase()] = i
  })
  return { rows, hMap }
}

function UploadCard({ title, desc, onSelect, file, uploading }: any) {
  const ref = useRef<HTMLInputElement>(null)
  return (
    <Card
      className="w-full border-dashed border-2 border-primary/30 bg-primary/5 hover:bg-primary/10 cursor-pointer"
      onClick={() => !uploading && ref.current?.click()}
    >
      <CardContent className="flex flex-col items-center justify-center py-10 px-6 text-center">
        <input
          type="file"
          accept=".csv"
          className="hidden"
          ref={ref}
          onChange={(e) => {
            if (e.target.files?.[0]) onSelect(e.target.files[0])
            if (ref.current) ref.current.value = ''
          }}
        />
        <div className="w-12 h-12 bg-white rounded-full flex items-center justify-center shadow-sm mb-4">
          {uploading ? (
            <Loader2 className="w-6 h-6 text-primary animate-spin" />
          ) : (
            <UploadCloud className="w-6 h-6 text-primary" />
          )}
        </div>
        <h3 className="text-lg font-semibold mb-1">{file ? file.name : title}</h3>
        <p className="text-sm text-muted-foreground">
          {file ? 'Arquivo selecionado pronto para processamento' : desc}
        </p>
      </CardContent>
    </Card>
  )
}

export default function Ingestion() {
  const [uploading, setUploading] = useState(false)
  const [fileStatus, setFileStatus] = useState<File | null>(null)
  const [filePagamentos, setFilePagamentos] = useState<File | null>(null)
  const [history, setHistory] = useState<ImportHistory[]>([])

  const fetchHistory = async () => {
    const { data, error } = await supabase
      .from('historico_importacoes' as any)
      .select('*')
      .order('data_importacao', { ascending: false })
      .limit(50)

    if (!error && data) {
      setHistory(
        data.map((d: any) => ({
          id: d.id,
          name: d.nome_arquivo,
          date: d.data_importacao,
          count: d.quantidade_registros,
          type: d.tipo_operacao,
          status: d.status_processamento as any,
        })),
      )
    }
  }

  useEffect(() => {
    fetchHistory()
  }, [])

  const addHistory = async (name: string, count: number, type: string, status: string) => {
    const { data: userAuth } = await supabase.auth.getUser()
    await supabase.from('historico_importacoes' as any).insert({
      nome_arquivo: name,
      quantidade_registros: count,
      tipo_operacao: type,
      status_processamento: status,
      user_id: userAuth.user?.id,
    })
    fetchHistory()
  }

  const processInclusao = async (file: File) => {
    setUploading(true)
    try {
      const { rows, hMap } = await parseCSV(file)
      const debits = []
      for (let i = 1; i < rows.length; i++) {
        const cols = rows[i]
        if (!cols[0]) continue
        debits.push({
          IdGuia: Number(cols[hMap['idguia']]),
          SetorOrigem: cols[hMap['setororigem']],
          IdOrigem: Number(cols[hMap['idorigem']]),
          CodTributo: Number(cols[hMap['codtributo']]),
          ExercicioLancto: Number(cols[hMap['exerciciolancto']]),
          SetorDevedor: cols[hMap['setordevedor']],
          IdDevedor: Number(cols[hMap['iddevedor']]),
          VlrOriginal: Number(cols[hMap['vlroriginal']] || 0),
          VlrCorrecao: Number(cols[hMap['vlrcorrecao']] || 0),
          VlrJuros: Number(cols[hMap['vlrjuros']] || 0),
          VlrMulta: Number(cols[hMap['vlrmulta']] || 0),
          VlrHonorarios: Number(cols[hMap['vlrhonorarios']] || 0),
          VlrTotalGuia: Number(cols[hMap['vlrtotalguia']] || 0),
        })
      }
      if (!debits.length) throw new Error('Nenhum dado válido.')
      for (let i = 0; i < debits.length; i += 500) {
        const { error } = await supabase
          .from('Debitos' as any)
          .upsert(debits.slice(i, i + 500), { onConflict: 'IdGuia' })
        if (error) throw error
      }
      toast.success(`${debits.length} débitos importados!`)
      await addHistory(file.name, debits.length, 'Inclusão', 'Concluído')
    } catch (err: any) {
      toast.error('Erro na importação', { description: err.message })
      await addHistory(file.name, 0, 'Inclusão', 'Erro')
    } finally {
      setUploading(false)
    }
  }

  const processAtualizacao = async (file: File) => {
    setUploading(true)
    try {
      const { rows, hMap } = await parseCSV(file)
      const items = []
      for (let i = 1; i < rows.length; i++) {
        if (!rows[i][0]) continue
        items.push({
          IdGuia: Number(rows[i][hMap['idguia']]),
          VlrJuros: Number(rows[i][hMap['vlrjuros']] || 0),
          VlrMulta: Number(rows[i][hMap['vlrmulta']] || 0),
          VlrCorrecao: Number(rows[i][hMap['vlrcorrecao']] || 0),
          VlrHonorarios: Number(rows[i][hMap['vlrhonorarios']] || 0),
          VlrTotalGuia: Number(rows[i][hMap['vlrtotalguia']] || 0),
        })
      }
      if (!items.length) throw new Error('Nenhum dado válido.')
      for (let i = 0; i < items.length; i += 50) {
        const chunk = items.slice(i, i + 50)
        await Promise.all(
          chunk.map((it) =>
            supabase
              .from('Debitos' as any)
              .update({
                VlrJuros: it.VlrJuros,
                VlrMulta: it.VlrMulta,
                VlrCorrecao: it.VlrCorrecao,
                VlrHonorarios: it.VlrHonorarios,
                VlrTotalGuia: it.VlrTotalGuia,
              })
              .eq('IdGuia', it.IdGuia),
          ),
        )
      }
      toast.success(`${items.length} débitos atualizados!`)
      await addHistory(file.name, items.length, 'Atualização', 'Concluído')
    } catch (err: any) {
      toast.error('Erro na atualização', { description: err.message })
      await addHistory(file.name, 0, 'Atualização', 'Erro')
    } finally {
      setUploading(false)
    }
  }

  const processBaixas = async () => {
    if (!fileStatus && !filePagamentos) return toast.error('Selecione ao menos um arquivo')
    setUploading(true)
    try {
      const { data: userAuth } = await supabase.auth.getUser()
      const userId = userAuth.user?.id

      const updates = new Map<
        number,
        {
          status?: string
          payments: { valor: number; parcela: number | null; dt_baixa?: string }[]
        }
      >()

      let statusFileName = ''
      let pmtFileName = ''

      if (fileStatus) {
        statusFileName = fileStatus.name
        const { rows, hMap } = await parseCSV(fileStatus)
        const idGuiaKey = Object.keys(hMap).find((k) => k.includes('idguia')) || 'idguia'
        const statusKey =
          Object.keys(hMap).find((k) => k.includes('statusguia') || k === 'status') || 'statusguia'

        for (let i = 1; i < rows.length; i++) {
          if (!rows[i][0]) continue
          const idGuia = Number(rows[i][hMap[idGuiaKey]])
          if (isNaN(idGuia)) continue
          const status = rows[i][hMap[statusKey]]
          if (!updates.has(idGuia)) updates.set(idGuia, { payments: [] })
          if (status) updates.get(idGuia)!.status = status
        }
      }

      if (filePagamentos) {
        pmtFileName = filePagamentos.name
        const { rows, hMap } = await parseCSV(filePagamentos)
        const idGuiaKey = Object.keys(hMap).find((k) => k.includes('idguia')) || 'idguia'
        const vlrPagoKey = Object.keys(hMap).find((k) => k.includes('vlrpago')) || 'vlrpago'
        const parcelaKey = Object.keys(hMap).find((k) => k.includes('nroparcela')) || 'nroparcela'
        const dtBaixaKey =
          Object.keys(hMap).find((k) => k.includes('dtbaixa') || k.includes('data')) || 'dtbaixa'

        for (let i = 1; i < rows.length; i++) {
          if (!rows[i][0]) continue
          const idGuia = Number(rows[i][hMap[idGuiaKey]])
          if (isNaN(idGuia)) continue
          const vlrPagoStr = rows[i][hMap[vlrPagoKey]]
          const vlrPago = Number(String(vlrPagoStr || '').replace(',', '.'))
          const parcelaStr = rows[i][hMap[parcelaKey]]
          const parcela = parcelaStr ? parseInt(String(parcelaStr).trim(), 10) : null
          const dtBaixa = rows[i][hMap[dtBaixaKey]] || ''

          if (isNaN(vlrPago) || vlrPago <= 0) continue
          if (!updates.has(idGuia)) updates.set(idGuia, { payments: [] })
          updates
            .get(idGuia)!
            .payments.push({
              valor: vlrPago,
              parcela: isNaN(parcela as number) ? null : parcela,
              dt_baixa: dtBaixa,
            })
        }
      }

      const entries = Array.from(updates.entries()).map(([id_guia, data]) => ({
        id_guia,
        status: data.status,
        payments: data.payments,
      }))

      if (!entries.length) throw new Error('Nenhum dado válido para processar.')

      let totalStChanges = 0
      let totalPmtRegs = 0
      let totalNotFound = 0

      for (let i = 0; i < entries.length; i += 1000) {
        const chunk = entries.slice(i, i + 1000)
        const { data, error } = await (supabase.rpc as any)('process_baixas_batch', {
          payload: chunk,
          p_user_id: userId,
        })
        if (error) throw error
        totalStChanges += data.status_changes || 0
        totalPmtRegs += data.payments_registered || 0
        totalNotFound += data.not_found || 0
      }

      const combinedName = [statusFileName, pmtFileName].filter(Boolean).join(' + ')
      toast.success('Baixas processadas!', {
        description: `${totalStChanges} status, ${totalPmtRegs} pagamentos processados. ${totalNotFound > 0 ? `${totalNotFound} não encontrados.` : ''}`,
      })

      await addHistory(combinedName, entries.length, 'Baixa', 'Concluído')
      setFileStatus(null)
      setFilePagamentos(null)
    } catch (err: any) {
      toast.error('Erro ao processar', { description: err.message })
      const combinedName = [fileStatus?.name, filePagamentos?.name].filter(Boolean).join(' + ')
      if (combinedName) {
        await addHistory(combinedName, 0, 'Baixa', 'Erro')
      }
    } finally {
      setUploading(false)
    }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto w-full flex flex-col items-center min-h-[80vh]">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-foreground">Ingestão de Dados</h1>
        <p className="text-muted-foreground mt-2">
          Gerencie a carga, atualização e baixa de débitos no sistema via CSV.
        </p>
      </div>

      <Tabs defaultValue="inclusao" className="w-full">
        <TabsList className="grid w-full grid-cols-3 mb-8">
          <TabsTrigger value="inclusao">Inclusão</TabsTrigger>
          <TabsTrigger value="atualizacao">Atualização</TabsTrigger>
          <TabsTrigger value="baixa">Baixa de Débitos</TabsTrigger>
        </TabsList>

        <TabsContent value="inclusao" className="space-y-4">
          <UploadCard
            title="Arquivo de Inclusão"
            desc="Faça o upload do seu arquivo CSV com a base completa de novos débitos."
            onSelect={processInclusao}
            uploading={uploading}
          />
        </TabsContent>

        <TabsContent value="atualizacao" className="space-y-4">
          <UploadCard
            title="Arquivo de Atualização"
            desc="CSV contendo IdGuia e valores a atualizar (Juros, Multa, Correção, etc)."
            onSelect={processAtualizacao}
            uploading={uploading}
          />
        </TabsContent>

        <TabsContent value="baixa" className="space-y-6">
          <div className="grid md:grid-cols-2 gap-4">
            <UploadCard
              title="Arquivo de Status"
              desc="CSV com IdGuia e StatusGuia."
              file={fileStatus}
              onSelect={setFileStatus}
              uploading={uploading}
            />
            <UploadCard
              title="Arquivo de Pagamentos"
              desc="CSV com VlrPago, NroParcela, IdGuia e DtBaixa."
              file={filePagamentos}
              onSelect={setFilePagamentos}
              uploading={uploading}
            />
          </div>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                setFileStatus(null)
                setFilePagamentos(null)
              }}
              disabled={uploading || (!fileStatus && !filePagamentos)}
            >
              Limpar Seleção
            </Button>
            <Button
              onClick={processBaixas}
              disabled={uploading || (!fileStatus && !filePagamentos)}
              className="w-full md:w-auto px-8"
            >
              {uploading ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null} Processar
              Baixas
            </Button>
          </div>
        </TabsContent>
      </Tabs>

      <div className="w-full mt-12">
        <h3 className="text-sm font-semibold text-muted-foreground mb-4 uppercase tracking-wider">
          Histórico de Importações
        </h3>
        <div className="bg-white rounded-lg border shadow-sm divide-y">
          {history.length === 0 ? (
            <div className="p-8 text-center text-muted-foreground text-sm">
              Nenhuma importação registrada no histórico.
            </div>
          ) : (
            history.map((h) => (
              <div
                key={h.id}
                className="p-4 flex items-center justify-between hover:bg-slate-50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                  <div>
                    <p className="font-medium text-sm flex items-center gap-2">
                      {h.name}{' '}
                      <span className="text-[10px] bg-muted px-2 py-0.5 rounded-full text-muted-foreground border">
                        {h.type}
                      </span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {format(new Date(h.date), "dd/MM/yyyy 'às' HH:mm")} • {h.count} registros
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2 text-sm font-medium">
                  {h.status === 'Concluído' ? (
                    <span className="text-emerald-600 flex items-center gap-1">
                      <CheckCircle2 className="w-4 h-4" /> Concluído
                    </span>
                  ) : h.status === 'Processando' ? (
                    <span className="text-amber-600 flex items-center gap-1">
                      <Loader2 className="w-4 h-4 animate-spin" /> Processando
                    </span>
                  ) : (
                    <span className="text-destructive flex items-center gap-1">
                      <AlertCircle className="w-4 h-4" /> Erro
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
