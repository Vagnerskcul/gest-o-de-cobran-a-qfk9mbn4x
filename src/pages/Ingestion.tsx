import { useState, useRef } from 'react'
import { UploadCloud, FileSpreadsheet, CheckCircle2, Loader2, AlertCircle } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { toast } from 'sonner'
import { supabase } from '@/lib/supabase/client'
import { format } from 'date-fns'

interface ImportHistory {
  id: string
  name: string
  date: string
  count: number
  status: 'Concluído' | 'Erro' | 'Processando'
}

export default function Ingestion() {
  const [uploading, setUploading] = useState(false)
  const [history, setHistory] = useState<ImportHistory[]>([
    {
      id: '1',
      name: 'base_devedores_jan2025.csv',
      date: new Date().toISOString(),
      count: 15420,
      status: 'Concluído',
    },
  ])
  const fileInputRef = useRef<HTMLInputElement>(null)

  const processCSV = async (file: File) => {
    setUploading(true)
    try {
      const text = await file.text()
      const rows = text.split('\n').map((r) => r.split(/[,;]/).map((c) => c.trim()))
      const headers = rows[0]

      const hMap: Record<string, number> = {}
      headers.forEach((h, i) => {
        hMap[h.trim()] = i
      })

      const debits = []
      for (let i = 1; i < rows.length; i++) {
        if (!rows[i] || rows[i].length < headers.length || !rows[i][0]) continue
        const cols = rows[i]

        debits.push({
          IdGuia: Number(cols[hMap['IdGuia']]),
          SetorOrigem: cols[hMap['SetorOrigem']],
          IdOrigem: Number(cols[hMap['IdOrigem']]),
          CodTributo: Number(cols[hMap['CodTributo']]),
          ExercicioLancto: Number(cols[hMap['ExercicioLancto']]),
          SetorDevedor: cols[hMap['SetorDevedor']],
          IdDevedor: Number(cols[hMap['IdDevedor']]),
          VlrOriginal: Number(cols[hMap['VlrOriginal']] || 0),
          VlrCorrecao: Number(cols[hMap['VlrCorrecao']] || 0),
          VlrJuros: Number(cols[hMap['VlrJuros']] || 0),
          VlrMulta: Number(cols[hMap['VlrMulta']] || 0),
          VlrHonorarios: Number(cols[hMap['VlrHonorarios']] || 0),
          VlrTotalGuia: Number(cols[hMap['VlrTotalGuia']] || 0),
        })
      }

      if (debits.length === 0) {
        throw new Error('Nenhum dado válido encontrado no arquivo.')
      }

      const chunkSize = 500
      for (let i = 0; i < debits.length; i += chunkSize) {
        const chunk = debits.slice(i, i + chunkSize)
        const { error } = await supabase
          .from('Debitos' as any)
          .upsert(chunk, { onConflict: 'IdGuia' })
        if (error) throw error
      }

      toast.success(`${debits.length} débitos importados com sucesso!`)

      setHistory((prev) => [
        {
          id: crypto.randomUUID(),
          name: file.name,
          date: new Date().toISOString(),
          count: debits.length,
          status: 'Concluído',
        },
        ...prev,
      ])
    } catch (err: any) {
      toast.error('Erro ao importar', { description: err.message })
    } finally {
      setUploading(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      if (!file.name.endsWith('.csv')) {
        toast.error('Formato inválido. Selecione um arquivo .csv')
        return
      }
      processCSV(file)
    }
  }

  return (
    <div className="p-6 max-w-4xl mx-auto w-full flex flex-col items-center justify-center min-h-[80vh]">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-foreground">Importação de Dados</h1>
        <p className="text-muted-foreground mt-2">
          Faça o upload do seu arquivo CSV com a base de débitos (novo formato incluindo
          VlrOriginal, VlrCorrecao, VlrHonorarios).
        </p>
      </div>

      <input
        type="file"
        accept=".csv"
        className="hidden"
        ref={fileInputRef}
        onChange={handleFileChange}
      />

      <Card
        className="w-full border-dashed border-2 border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors cursor-pointer"
        onClick={() => !uploading && fileInputRef.current?.click()}
      >
        <CardContent className="flex flex-col items-center justify-center py-20 px-6 text-center">
          <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-6">
            {uploading ? (
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
            ) : (
              <UploadCloud className="w-8 h-8 text-primary" />
            )}
          </div>
          <h3 className="text-xl font-semibold mb-2">
            {uploading ? 'Processando arquivo...' : 'Arraste e solte o seu arquivo aqui'}
          </h3>
          <p className="text-sm text-muted-foreground mb-6">
            {uploading
              ? 'Isso pode levar alguns instantes.'
              : 'ou clique para procurar no seu computador (máx 50MB, .csv)'}
          </p>
          <Button className="bg-primary hover:bg-primary/90 text-white px-8" disabled={uploading}>
            {uploading ? 'Importando...' : 'Selecionar Arquivo'}
          </Button>
        </CardContent>
      </Card>

      <div className="w-full mt-12">
        <h3 className="text-sm font-semibold text-muted-foreground mb-4 uppercase tracking-wider">
          Histórico de Importações
        </h3>
        <div className="bg-white rounded-lg border shadow-sm divide-y">
          {history.map((h) => (
            <div key={h.id} className="p-4 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
                <div>
                  <p className="font-medium text-sm">{h.name}</p>
                  <p className="text-xs text-muted-foreground">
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
          ))}
        </div>
      </div>
    </div>
  )
}
