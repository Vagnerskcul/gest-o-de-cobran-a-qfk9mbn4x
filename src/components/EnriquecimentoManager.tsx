import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Badge } from '@/components/ui/badge'
import { Download, Upload, XCircle, Plus } from 'lucide-react'
import { ImportDialog } from './ImportDialog'

export function EnriquecimentoManager({ carteiraId, contribuintes, onLogAdded }: any) {
  const [processos, setProcessos] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [importDialog, setImportDialog] = useState<any>(null)

  const loadProcessos = async () => {
    let q = supabase
      .from('processos_enriquecimento')
      .select('*')
      .order('created_at', { ascending: false })
    if (carteiraId && carteiraId !== 'todas') {
      q = q.eq('carteira_id', carteiraId)
    } else {
      q = q.is('carteira_id', null)
    }
    const { data } = await q
    setProcessos(data || [])
  }

  useEffect(() => {
    loadProcessos()
  }, [carteiraId])

  const exportCsv = () => {
    let csv = 'CRC;CPF_CNPJ\n'
    contribuintes.forEach((c) => (csv += `${c.CRC};"${c.CgcCpf || ''}"\n`))
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    a.download = `exportacao_${carteiraId === 'todas' ? 'global' : carteiraId}.csv`
    a.click()
  }

  const handleExportNew = async () => {
    setLoading(true)
    const { data: user } = await supabase.auth.getUser()
    await supabase.from('processos_enriquecimento').insert({
      carteira_id: carteiraId === 'todas' ? null : carteiraId,
      user_id: user?.user?.id,
    })
    exportCsv()
    await loadProcessos()
    onLogAdded()
    setLoading(false)
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, process: any) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (evt) => {
      const result = evt.target?.result
      if (typeof result !== 'string') return
      const lines = result.split('\n').filter((l) => l.trim())
      if (lines.length > 0) {
        const delimiter = lines[0].includes(';') ? ';' : ','
        const headers = lines[0].split(delimiter).map((c) => c.replace(/^"|"$/g, '').trim())
        const rows = lines
          .slice(1)
          .map((l) => l.split(delimiter).map((c) => c.replace(/^"|"$/g, '').trim()))
        setImportDialog({ process, headers, rows, file })
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <div className="flex flex-col h-full gap-4 w-full">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h3 className="text-lg font-medium">Processos de Enriquecimento</h3>
          <p className="text-sm text-muted-foreground">
            Gerencie a exportação e importação de dados enriquecidos.
          </p>
        </div>
        <Button onClick={handleExportNew} disabled={loading}>
          <Plus className="w-4 h-4 mr-2" /> Novo Enriquecimento
        </Button>
      </div>

      <div className="border rounded-md bg-white flex-1 flex flex-col min-h-0">
        <div className="flex-1 overflow-auto">
          <Table>
            <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
              <TableRow>
                <TableHead className="w-[25%]">Data</TableHead>
                <TableHead className="w-[25%]">Status</TableHead>
                <TableHead className="text-right w-[50%]">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {processos.length === 0 && (
                <TableRow>
                  <TableCell colSpan={3} className="text-center text-muted-foreground py-8">
                    Nenhum processo.
                  </TableCell>
                </TableRow>
              )}
              {processos.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="text-sm">
                    {new Date(p.created_at).toLocaleString()}
                  </TableCell>
                  <TableCell>
                    <Badge
                      variant={
                        p.status === 'Concluído'
                          ? 'default'
                          : p.status === 'Cancelado'
                            ? 'destructive'
                            : 'secondary'
                      }
                    >
                      {p.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-right">
                    <div className="flex justify-end gap-2">
                      {p.status === 'Aguardando Importação' && (
                        <>
                          <Button variant="outline" size="sm" onClick={exportCsv}>
                            <Download className="w-4 h-4 mr-1" /> Exportar
                          </Button>
                          <div className="relative">
                            <Button size="sm" variant="default" className="w-full">
                              <Upload className="w-4 h-4 mr-1" /> Importar
                            </Button>
                            <input
                              type="file"
                              accept=".csv"
                              className="absolute inset-0 opacity-0 cursor-pointer"
                              onChange={(e) => handleFileSelect(e, p)}
                            />
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={async () => {
                              await supabase
                                .from('processos_enriquecimento')
                                .update({ status: 'Cancelado' })
                                .eq('id', p.id)
                              loadProcessos()
                            }}
                            className="text-destructive"
                          >
                            <XCircle className="w-4 h-4 mr-1" />
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </div>

      {importDialog && (
        <ImportDialog
          dialog={importDialog}
          contribuintes={contribuintes}
          onClose={() => setImportDialog(null)}
          onSuccess={() => {
            loadProcessos()
            onLogAdded()
          }}
        />
      )}
    </div>
  )
}
