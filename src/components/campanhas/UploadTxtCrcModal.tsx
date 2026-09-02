import { useState, useRef } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Upload,
  FileText,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  Trash2,
  Filter,
  CheckSquare,
} from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { toast } from 'sonner'

interface UploadTxtCrcModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onApplyTxtFilter: (
    crcs: number[],
    mode: 'filter_and_select' | 'filter_only' | 'select_only',
  ) => void
}

interface ParseResult {
  fileName: string
  fileSize: number
  rawLinesCount: number
  validParsedCrcs: number[]
  invalidLinesCount: number
  foundInDbCount: number
  notFoundInDbCount: number
  foundCrcs: number[]
  notFoundCrcs: number[]
}

export function UploadTxtCrcModal({
  open,
  onOpenChange,
  onApplyTxtFilter,
}: UploadTxtCrcModalProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [processing, setProcessing] = useState(false)
  const [parseResult, setParseResult] = useState<ParseResult | null>(null)
  const [applyMode, setApplyMode] = useState<'filter_and_select' | 'filter_only' | 'select_only'>(
    'filter_and_select',
  )

  const resetState = () => {
    setParseResult(null)
    setProcessing(false)
    if (fileInputRef.current) fileInputRef.current.value = ''
  }

  const handleClose = () => {
    resetState()
    onOpenChange(false)
  }

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.name.toLowerCase().endsWith('.txt')) {
      toast.error('Por favor, selecione um arquivo de texto (.txt)')
      return
    }

    setProcessing(true)
    setParseResult(null)

    try {
      const text = await file.text()
      // Split lines, sanitize
      const rawLines = text.split(/\r?\n/)
      const rawLinesCount = rawLines.length

      const candidateCrcs: number[] = []
      let invalidCount = 0

      for (const line of rawLines) {
        const trimmed = line.trim()
        if (!trimmed) continue // ignore empty lines

        // Normalização tolerante: extrair apenas números ou remover caracteres não numéricos/pontuação
        // Se a linha contiver "CRC: 12345" ou "00012345" ou "12.345"
        const cleanDigits = trimmed.replace(/\D/g, '')
        if (cleanDigits.length > 0) {
          const num = parseInt(cleanDigits, 10)
          if (!isNaN(num) && num > 0) {
            candidateCrcs.push(num)
          } else {
            invalidCount++
          }
        } else {
          invalidCount++
        }
      }

      // Deduplicate parsed CRCs
      const uniqueCandidateCrcs = Array.from(new Set(candidateCrcs))

      if (uniqueCandidateCrcs.length === 0) {
        toast.error('Nenhum CRC numérico válido encontrado no arquivo .txt')
        setProcessing(false)
        return
      }

      // Query database to check which CRCs exist in Contribuintes table
      const CHUNK_SIZE = 500
      const foundInDb: number[] = []

      for (let i = 0; i < uniqueCandidateCrcs.length; i += CHUNK_SIZE) {
        const chunk = uniqueCandidateCrcs.slice(i, i + CHUNK_SIZE)
        const { data, error } = await supabase.from('Contribuintes').select('CRC').in('CRC', chunk)

        if (!error && data) {
          for (const item of data) {
            foundInDb.push(Number(item.CRC))
          }
        }
      }

      const foundSet = new Set(foundInDb)
      const notFound = uniqueCandidateCrcs.filter((c) => !foundSet.has(c))

      setParseResult({
        fileName: file.name,
        fileSize: file.size,
        rawLinesCount,
        validParsedCrcs: uniqueCandidateCrcs,
        invalidLinesCount: invalidCount,
        foundInDbCount: foundInDb.length,
        notFoundInDbCount: notFound.length,
        foundCrcs: foundInDb,
        notFoundCrcs: notFound,
      })
    } catch (err: any) {
      console.error('Error reading file:', err)
      toast.error('Erro ao processar arquivo .txt', { description: err.message })
    } finally {
      setProcessing(false)
    }
  }

  const handleConfirmApply = () => {
    if (!parseResult || parseResult.foundCrcs.length === 0) {
      toast.error('Nenhum contribuinte encontrado no sistema a partir deste arquivo.')
      return
    }

    onApplyTxtFilter(parseResult.foundCrcs, applyMode)
    toast.success(
      `Filtro aplicado: ${parseResult.foundCrcs.length} contribuinte(s) carregado(s) a partir de "${parseResult.fileName}"!`,
    )
    handleClose()
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b">
          <div className="flex items-center gap-2">
            <div className="p-2 bg-purple-50 rounded-lg text-purple-600">
              <FileText className="w-5 h-5" />
            </div>
            <div>
              <DialogTitle className="text-lg font-bold text-slate-900">
                Filtrar / Selecionar por Arquivo .TXT de CRCs
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground mt-0.5">
                Faça upload de um arquivo contendo um código de CRC por linha para localizar e
                marcar contribuintes em lote.
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="p-6 space-y-5 overflow-y-auto flex-1">
          {/* File Upload Zone */}
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleFileChange}
            accept=".txt,text/plain"
            className="hidden"
          />

          {!parseResult ? (
            <div
              onClick={() => fileInputRef.current?.click()}
              className="border-2 border-dashed border-purple-200 hover:border-purple-400 bg-purple-50/30 hover:bg-purple-50/70 transition-colors rounded-xl p-8 flex flex-col items-center justify-center gap-3 cursor-pointer text-center"
            >
              {processing ? (
                <>
                  <Loader2 className="w-10 h-10 text-primary animate-spin" />
                  <p className="text-sm font-medium text-slate-700">
                    Lendo e validando CRCs no banco de dados...
                  </p>
                  <span className="text-xs text-muted-foreground">
                    Isso pode levar alguns segundos dependendo do tamanho.
                  </span>
                </>
              ) : (
                <>
                  <div className="p-3 bg-purple-100/80 rounded-full text-purple-700">
                    <Upload className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-sm font-bold text-slate-800">
                      Clique para selecionar o arquivo .txt
                    </p>
                    <p className="text-xs text-slate-500 mt-1">
                      O arquivo deve conter 1 CRC por linha (com ou sem formatação/zeros à
                      esquerda).
                    </p>
                  </div>
                  <Badge
                    variant="outline"
                    className="text-[11px] bg-white border-purple-200 text-purple-700"
                  >
                    Formato suportado: .TXT
                  </Badge>
                </>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {/* Arquivo selecionado */}
              <div className="p-3 bg-slate-50 border rounded-lg flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <FileText className="w-5 h-5 text-purple-600 shrink-0" />
                  <div className="text-xs">
                    <p className="font-semibold text-slate-900">{parseResult.fileName}</p>
                    <p className="text-muted-foreground">
                      {(parseResult.fileSize / 1024).toFixed(1)} KB •{' '}
                      {parseResult.validParsedCrcs.length} CRCs únicos lidos
                    </p>
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={resetState}
                  className="h-8 text-xs text-slate-500 hover:text-red-600"
                >
                  <Trash2 className="w-3.5 h-3.5 mr-1" /> Trocar Arquivo
                </Button>
              </div>

              {/* Cards de Resumo */}
              <div className="grid grid-cols-3 gap-2">
                <div className="bg-slate-100 p-3 rounded-lg border text-center">
                  <span className="text-[11px] text-muted-foreground font-medium uppercase block">
                    Lidos no Arquivo
                  </span>
                  <span className="text-lg font-bold text-slate-800">
                    {parseResult.validParsedCrcs.length}
                  </span>
                  <span className="text-[10px] text-slate-500 block">CRCs únicos</span>
                </div>

                <div className="bg-emerald-50 border border-emerald-200 p-3 rounded-lg text-center">
                  <span className="text-[11px] text-emerald-700 font-medium uppercase block">
                    Encontrados
                  </span>
                  <span className="text-lg font-bold text-emerald-700">
                    {parseResult.foundInDbCount}
                  </span>
                  <span className="text-[10px] text-emerald-600 block">no sistema</span>
                </div>

                <div className="bg-amber-50 border border-amber-200 p-3 rounded-lg text-center">
                  <span className="text-[11px] text-amber-700 font-medium uppercase block">
                    Não Encontrados
                  </span>
                  <span className="text-lg font-bold text-amber-700">
                    {parseResult.notFoundInDbCount}
                  </span>
                  <span className="text-[10px] text-amber-600 block">ausentes no cadastro</span>
                </div>
              </div>

              {/* Detalhes e Status */}
              {parseResult.notFoundInDbCount > 0 && (
                <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-lg text-xs space-y-1.5">
                  <div className="flex items-center gap-1.5 font-semibold text-amber-800">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                    <span>
                      {parseResult.notFoundInDbCount} CRC(s) do arquivo não existem na base de
                      Contribuintes
                    </span>
                  </div>
                  <p className="text-amber-700 text-[11px]">
                    Exemplos de CRCs não encontrados:{' '}
                    {parseResult.notFoundCrcs.slice(0, 10).join(', ')}
                    {parseResult.notFoundCrcs.length > 10 ? '...' : ''}
                  </p>
                </div>
              )}

              {parseResult.foundInDbCount === 0 && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-lg text-xs flex items-center gap-2 text-red-800">
                  <XCircle className="w-4 h-4 text-red-600 shrink-0" />
                  <span>
                    Nenhum dos CRCs informados no arquivo foi localizado no cadastro de
                    contribuintes.
                  </span>
                </div>
              )}

              {/* Opções de Aplicação */}
              {parseResult.foundInDbCount > 0 && (
                <div className="space-y-2 pt-2 border-t">
                  <span className="text-xs font-bold uppercase text-slate-700">
                    Como aplicar no grid:
                  </span>
                  <div className="grid grid-cols-1 gap-2">
                    <label
                      className={`flex items-start gap-3 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        applyMode === 'filter_and_select'
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                      onClick={() => setApplyMode('filter_and_select')}
                    >
                      <input
                        type="radio"
                        name="applyMode"
                        checked={applyMode === 'filter_and_select'}
                        onChange={() => setApplyMode('filter_and_select')}
                        className="mt-0.5"
                      />
                      <div>
                        <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <CheckSquare className="w-3.5 h-3.5 text-primary" /> Filtrar o grid e
                          deixar todos selecionados (Recomendado)
                        </span>
                        <p className="text-muted-foreground mt-0.5">
                          O grid exibirá apenas os {parseResult.foundInDbCount} contribuintes do
                          arquivo e já os deixará marcados para envio.
                        </p>
                      </div>
                    </label>

                    <label
                      className={`flex items-start gap-3 p-2.5 rounded-lg border text-xs cursor-pointer transition-colors ${
                        applyMode === 'filter_only'
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-slate-200 hover:bg-slate-50'
                      }`}
                      onClick={() => setApplyMode('filter_only')}
                    >
                      <input
                        type="radio"
                        name="applyMode"
                        checked={applyMode === 'filter_only'}
                        onChange={() => setApplyMode('filter_only')}
                        className="mt-0.5"
                      />
                      <div>
                        <span className="font-semibold text-slate-900 flex items-center gap-1.5">
                          <Filter className="w-3.5 h-3.5 text-purple-600" /> Apenas filtrar o grid
                          (sem marcar automaticamente)
                        </span>
                        <p className="text-muted-foreground mt-0.5">
                          Exibe apenas os contribuintes correspondentes para você selecionar
                          manualmente.
                        </p>
                      </div>
                    </label>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter className="p-4 border-t bg-slate-50 flex items-center justify-between">
          <Button variant="outline" size="sm" onClick={handleClose}>
            Cancelar
          </Button>

          {parseResult && parseResult.foundInDbCount > 0 && (
            <Button
              size="sm"
              onClick={handleConfirmApply}
              className="bg-primary hover:bg-primary/90 text-white"
            >
              <CheckCircle2 className="w-4 h-4 mr-1.5" />
              Aplicar {parseResult.foundInDbCount} Contribuinte(s)
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
