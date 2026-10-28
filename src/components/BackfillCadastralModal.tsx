import { useState } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Progress } from '@/components/ui/progress'
import {
  RefreshCw,
  Loader2,
  CheckCircle2,
  AlertTriangle,
  Building2,
  Database,
  HelpCircle,
} from 'lucide-react'
import {
  executarBackfillEmLote,
  type BackfillDebitoItem,
  type BackfillResumo,
} from '@/services/backfill-cadastral'

interface BackfillCadastralModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  itens: BackfillDebitoItem[]
  onSuccess: () => void
}

export function BackfillCadastralModal({
  open,
  onOpenChange,
  itens,
  onSuccess,
}: BackfillCadastralModalProps) {
  const [running, setRunning] = useState(false)
  const [currentProgress, setCurrentProgress] = useState(0)
  const [currentItem, setCurrentItem] = useState<BackfillDebitoItem | null>(null)
  const [resumo, setResumo] = useState<BackfillResumo | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  const handleStart = async () => {
    if (itens.length === 0) return
    setRunning(true)
    setErrorMessage(null)
    setResumo(null)
    setCurrentProgress(0)

    try {
      const res = await executarBackfillEmLote(itens, (current, total, item) => {
        const pct = Math.round((current / total) * 100)
        setCurrentProgress(pct)
        if (item) setCurrentItem(item)
      })

      setResumo(res)
      onSuccess()
    } catch (err: any) {
      setErrorMessage(err.message || 'Erro durante o processo de atualização cadastral.')
    } finally {
      setRunning(false)
    }
  }

  const handleClose = () => {
    if (running) return
    setResumo(null)
    setErrorMessage(null)
    setCurrentItem(null)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <RefreshCw className="w-5 h-5 text-primary" />
            Atualização de Cadastros (Backfill)
          </DialogTitle>
          <DialogDescription>
            Consulta direta à API tributária municipal para preencher os dados faltantes de imóveis
            e contribuintes (Inscrição, Contribuinte e CPF).
          </DialogDescription>
        </DialogHeader>

        {resumo ? (
          <div className="py-4 space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900">Atualização Finalizada!</h3>
              <p className="text-xs text-muted-foreground mt-1">
                A base cadastral local foi sincronizada com a API tributária preservando os dados já
                existentes.
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2 text-center">
              <div className="p-3 bg-slate-50 border rounded-lg">
                <div className="text-xs text-muted-foreground">Total</div>
                <div className="text-xl font-bold text-slate-800">{resumo.totalSelecionados}</div>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                <div className="text-xs text-emerald-700">Atualizados</div>
                <div className="text-xl font-bold text-emerald-700">{resumo.totalAtualizados}</div>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <div className="text-xs text-amber-700">Não Encontrados</div>
                <div className="text-xl font-bold text-amber-700">{resumo.totalNaoEncontrados}</div>
              </div>
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg">
                <div className="text-xs text-rose-700">Erros</div>
                <div className="text-xl font-bold text-rose-700">{resumo.totalErros}</div>
              </div>
            </div>

            {resumo.detalhesErros.length > 0 && (
              <div className="max-h-28 overflow-y-auto p-2 bg-rose-50 border border-rose-200 rounded text-xs text-rose-800 space-y-1">
                <div className="font-semibold">Ocorrências observadas:</div>
                {resumo.detalhesErros.slice(0, 5).map((e, idx) => (
                  <div key={idx}>• {e}</div>
                ))}
                {resumo.detalhesErros.length > 5 && (
                  <div>e mais {resumo.detalhesErros.length - 5} erros...</div>
                )}
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button onClick={handleClose} className="w-full bg-primary">
                Concluir e Atualizar Grade
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            <div className="p-3 bg-slate-50 border rounded-lg space-y-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                  <Database className="w-4 h-4 text-primary" />
                  Débitos Alvo da Atualização
                </span>
                <span className="font-mono font-bold text-primary">{itens.length} registro(s)</span>
              </div>
              <p className="text-xs text-muted-foreground">
                Os registros serão consultados por lote pequeno via query oficial tributária. Erros
                individuais não interrompem o lote e o resumo final será apresentado ao término.
              </p>
            </div>

            <div className="p-3 bg-blue-50/70 border border-blue-200 rounded-lg text-xs text-blue-900 space-y-1">
              <div className="flex items-center gap-1.5 font-semibold">
                <Building2 className="w-4 h-4 text-blue-700" />
                Regras de Proteção de Dados
              </div>
              <ul className="list-disc pl-4 space-y-0.5 text-blue-800">
                <li>Preenchimento apenas de campos vazios ou nulos;</li>
                <li>Dados cadastrais já existentes são estritamente preservados;</li>
                <li>
                  Vínculos de proprietários são resolvidos pela relação do cadastro do imóvel.
                </li>
              </ul>
            </div>

            {errorMessage && (
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg text-xs text-rose-800 flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <div className="flex-1">
                  <strong>Erro:</strong> {errorMessage}
                </div>
              </div>
            )}

            {running && (
              <div className="space-y-2 py-2">
                <div className="flex items-center justify-between text-xs font-medium text-slate-700">
                  <span className="flex items-center gap-2">
                    <Loader2 className="w-4 h-4 animate-spin text-primary" />
                    Consultando API tributária...{' '}
                    {currentItem ? `(Cadastro #${currentItem.idOrigem})` : ''}
                  </span>
                  <span className="font-mono">{currentProgress}%</span>
                </div>
                <Progress value={currentProgress} className="h-2" />
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={handleClose} disabled={running}>
                Cancelar
              </Button>
              <Button
                onClick={handleStart}
                disabled={running || itens.length === 0}
                className="gap-2 bg-primary"
              >
                {running ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processando...
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    Iniciar Atualização ({itens.length})
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
