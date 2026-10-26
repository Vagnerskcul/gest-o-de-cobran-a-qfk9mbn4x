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
import { ScrollArea } from '@/components/ui/scroll-area'
import { Download, Upload, XCircle, Plus, Loader2, Sparkles } from 'lucide-react'
import { ImportDialog } from './ImportDialog'
import { EnriquecerAssertivaModal } from './EnriquecerAssertivaModal'
import {
  fetchContribuintesForExport,
  fetchContribuintesByCrcs,
  fetchAllContribuinteCrcs,
  type ContribuinteWithContatos,
  type EnriquecimentoFilterState,
} from '@/services/contribuintes'
import { toast } from 'sonner'

interface Props {
  filters: EnriquecimentoFilterState
  contribuintes: ContribuinteWithContatos[]
  selectedCrcs: number[]
  allSelected: boolean
  totalCount?: number
  onLogAdded: () => void
}

export function EnriquecimentoManager({
  filters,
  contribuintes,
  selectedCrcs,
  allSelected,
  totalCount = 0,
  onLogAdded,
}: Props) {
  const [processos, setProcessos] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const [importDialog, setImportDialog] = useState<any>(null)
  const [assertivaOpen, setAssertivaOpen] = useState(false)

  const loadProcessos = async () => {
    const { data } = await supabase
      .from('processos_enriquecimento')
      .select('*')
      .order('created_at', { ascending: false })
    setProcessos(data || [])
  }

  useEffect(() => {
    loadProcessos()
  }, [])

  const effectiveSelectedCount = allSelected
    ? totalCount || selectedCrcs.length
    : selectedCrcs.length

  const downloadCsv = (csv: string, filename: string) => {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8;' }))
    a.download = filename
    a.click()
  }

  const handleExportNew = async () => {
    if (effectiveSelectedCount === 0) {
      toast.warning('Selecione ao menos um contribuinte para gerar o enriquecimento.')
      return
    }

    setLoading(true)
    try {
      const { data: userRes } = await supabase.auth.getUser()

      let crcsToUse: number[] = []

      if (allSelected) {
        crcsToUse = await fetchAllContribuinteCrcs(filters)
      } else if (selectedCrcs.length > 0) {
        crcsToUse = selectedCrcs
      }

      if (!crcsToUse || crcsToUse.length === 0) {
        toast.error('Nenhum contribuinte selecionado ou encontrado.')
        setLoading(false)
        return
      }

      const exportData = await fetchContribuintesByCrcs(crcsToUse)
      let csv = 'CRC;CPF_CNPJ;NOME\n'
      exportData.forEach((c) => {
        const cleanVal = (val: string | null | undefined) => `"${(val || '').replace(/"/g, '""')}"`
        csv += `${c.crc};${cleanVal(c.cgccpf)};${cleanVal(c.nome)}\n`
      })

      const { data: proc, error: insertErr } = await supabase
        .from('processos_enriquecimento')
        .insert({
          carteira_id: filters.carteiraIds.length === 1 ? filters.carteiraIds[0] : null,
          user_id: userRes?.user?.id,
          quantidade_registros: crcsToUse.length,
          crcs: crcsToUse,
          status: 'Aguardando Importação',
        } as any)
        .select()
        .single()

      if (insertErr) {
        console.error('Erro ao criar processo:', insertErr)
        toast.error('Erro ao salvar o processo de enriquecimento.')
        setLoading(false)
        return
      }

      downloadCsv(csv, `enriquecimento_${proc?.id || 'export'}.csv`)
      toast.success(`Processo criado com sucesso (${crcsToUse.length} registros).`)
      await loadProcessos()
      onLogAdded()
    } catch (err) {
      console.error('Erro no enriquecimento:', err)
      toast.error('Ocorreu um erro ao gerar o enriquecimento.')
    } finally {
      setLoading(false)
    }
  }

  const handleExportExisting = async (processItem: any) => {
    setLoading(true)
    try {
      const explicitCrcs = processItem?.crcs as number[] | null
      let exportData: { crc: number; cgccpf: string | null; nome?: string | null }[] = []

      if (explicitCrcs && Array.isArray(explicitCrcs) && explicitCrcs.length > 0) {
        exportData = await fetchContribuintesByCrcs(explicitCrcs)
      } else if (filters) {
        exportData = await fetchContribuintesForExport(filters)
      }

      if (exportData.length === 0) {
        toast.warning('Nenhum registro encontrado para exportar.')
        return
      }

      let csv = 'CRC;CPF_CNPJ;NOME\n'
      exportData.forEach((c) => {
        const cleanVal = (val: string | null | undefined) => `"${(val || '').replace(/"/g, '""')}"`
        csv += `${c.crc};${cleanVal(c.cgccpf)};${cleanVal(c.nome)}\n`
      })
      downloadCsv(csv, `enriquecimento_${processItem.id}.csv`)
      toast.success('Arquivo exportado com sucesso.')
    } catch (err) {
      console.error('Erro ao exportar processo:', err)
      toast.error('Erro ao exportar dados do processo.')
    } finally {
      setLoading(false)
    }
  }

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>, processItem: any) => {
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
        setImportDialog({ process: processItem, headers, rows, file })
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  const handleImportSuccess = async () => {
    const processId = importDialog?.process?.id
    if (processId) {
      await supabase
        .from('processos_enriquecimento')
        .update({ status: 'Concluído' })
        .eq('id', processId)
    }
    loadProcessos()
    onLogAdded()
    setImportDialog(null)
  }

  return (
    <div className="flex flex-col h-full gap-4 w-full">
      <div className="flex flex-col gap-3">
        {effectiveSelectedCount > 0 ? (
          <p className="text-sm text-primary font-medium">
            {effectiveSelectedCount} contribuinte(s) selecionado(s) serão incluídos no novo
            processo.
          </p>
        ) : (
          <p className="text-sm text-amber-600 font-medium">
            Nenhum contribuinte selecionado. Selecione registros na tabela para gerar o
            enriquecimento.
          </p>
        )}

        <div className="flex items-center gap-2 flex-wrap">
          <Button
            onClick={handleExportNew}
            disabled={loading || effectiveSelectedCount === 0}
            variant="outline"
            className="w-full sm:w-auto"
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" /> Gerando planilha...
              </>
            ) : (
              <>
                <Download className="w-4 h-4 mr-2" /> Exportar Planilha Enriquecimento
              </>
            )}
          </Button>

          <Button
            onClick={() => {
              if (effectiveSelectedCount === 0) {
                toast.warning('Selecione ao menos um contribuinte para consultar na Assertiva.')
                return
              }
              setAssertivaOpen(true)
            }}
            disabled={loading || effectiveSelectedCount === 0}
            className="w-full sm:w-auto bg-indigo-600 hover:bg-indigo-700 text-white font-semibold gap-2 shadow-sm"
          >
            <Sparkles className="w-4 h-4" />
            Enriquecer via Assertiva (API) ({effectiveSelectedCount})
          </Button>
        </div>
      </div>

      <ScrollArea className="flex-1 border rounded-md bg-white min-h-[300px]">
        <Table className="w-full">
          <TableHeader className="bg-slate-50 sticky top-0 z-10">
            <TableRow>
              <TableHead className="w-[170px] whitespace-nowrap">Data</TableHead>
              <TableHead className="w-[150px] whitespace-nowrap">Status</TableHead>
              <TableHead className="w-[100px] text-center whitespace-nowrap">Registros</TableHead>
              <TableHead className="text-right whitespace-nowrap">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {processos.length === 0 && (
              <TableRow>
                <TableCell colSpan={4} className="text-center text-muted-foreground py-8">
                  Nenhum processo cadastrado.
                </TableCell>
              </TableRow>
            )}
            {processos.map((p) => {
              const explicitCrcs = p.crcs as number[] | null
              const crcCount = Array.isArray(explicitCrcs) ? explicitCrcs.length : 0
              const totalRegs = p.quantidade_registros || crcCount || 0
              const hasRegisters = totalRegs > 0

              return (
                <TableRow key={p.id}>
                  <TableCell className="text-xs sm:text-sm whitespace-nowrap font-medium">
                    {new Date(p.created_at).toLocaleString('pt-BR', {
                      dateStyle: 'short',
                      timeStyle: 'medium',
                    })}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <Badge
                      variant={
                        p.status === 'Concluído'
                          ? 'default'
                          : p.status === 'Cancelado'
                            ? 'destructive'
                            : 'secondary'
                      }
                      className="whitespace-nowrap"
                    >
                      {p.status}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-sm font-semibold text-center whitespace-nowrap">
                    {totalRegs > 0 ? totalRegs : '-'}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap">
                    <div className="flex items-center justify-end gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => handleExportExisting(p)}
                        disabled={loading || !hasRegisters}
                        title={
                          !hasRegisters ? 'Nenhum registro para exportar' : 'Exportar arquivo CSV'
                        }
                      >
                        <Download className="w-3.5 h-3.5 mr-1.5" />
                        <span>Exportar</span>
                      </Button>

                      {p.status === 'Aguardando Importação' && (
                        <>
                          <div className="relative inline-block">
                            <Button size="sm" variant="default" disabled={loading}>
                              <Upload className="w-3.5 h-3.5 mr-1.5" />
                              <span>Importar</span>
                            </Button>
                            <input
                              type="file"
                              accept=".csv"
                              className="absolute inset-0 opacity-0 cursor-pointer"
                              onChange={(e) => handleFileSelect(e, p)}
                              disabled={loading}
                            />
                          </div>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="text-destructive hover:text-destructive hover:bg-destructive/10 px-2"
                            disabled={loading}
                            title="Cancelar processo"
                            onClick={async () => {
                              await supabase
                                .from('processos_enriquecimento')
                                .update({ status: 'Cancelado' })
                                .eq('id', p.id)
                              loadProcessos()
                            }}
                          >
                            <XCircle className="w-4 h-4" />
                          </Button>
                        </>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </ScrollArea>

      {importDialog && (
        <ImportDialog
          dialog={importDialog}
          contribuintes={contribuintes}
          onClose={() => setImportDialog(null)}
          onSuccess={handleImportSuccess}
        />
      )}

      {/* Modal de Enriquecimento Automático via Assertiva */}
      <EnriquecerAssertivaModal
        open={assertivaOpen}
        onOpenChange={setAssertivaOpen}
        selectedContribuintes={
          allSelected ? contribuintes : contribuintes.filter((c) => selectedCrcs.includes(c.CRC))
        }
        onSuccess={() => {
          onLogAdded()
          loadProcessos()
        }}
      />
    </div>
  )
}
