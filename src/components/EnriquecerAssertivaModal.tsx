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
import { Badge } from '@/components/ui/badge'
import { Progress } from '@/components/ui/progress'
import {
  Sparkles,
  Loader2,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Phone,
  Mail,
  ShieldAlert,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  enriquecerViaAssertiva,
  type ContribuinteWithContatos,
  type AssertivaEnriquecerResponse,
} from '@/services/contribuintes'

interface EnriquecerAssertivaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedContribuintes?: ContribuinteWithContatos[]
  contribuinte?: ContribuinteWithContatos | null
  onSuccess: () => void
}

export function EnriquecerAssertivaModal({
  open,
  onOpenChange,
  selectedContribuintes = [],
  contribuinte,
  onSuccess,
}: EnriquecerAssertivaModalProps) {
  const listaAlvo = contribuinte ? [contribuinte] : selectedContribuintes
  const [running, setRunning] = useState(false)
  const [currentProgress, setCurrentProgress] = useState(0)
  const [result, setResult] = useState<AssertivaEnriquecerResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Filtrar contribuintes que realmente não possuem telefone ou e-mail válido
  const semContato = listaAlvo.filter((c) => {
    const hasPhoneInContatos = c.contatos?.some(
      (ct) =>
        ct.tipo &&
        (ct.tipo.toLowerCase().includes('telefone') || ct.tipo.toLowerCase().includes('celular')),
    )
    const hasEmailInContatos = c.contatos?.some(
      (ct) => ct.tipo && ct.tipo.toLowerCase().includes('email'),
    )
    const hasPhoneInMain = Boolean(c.Telefones && c.Telefones.trim())
    const hasEmailInMain = Boolean(c.Email && c.Email.trim())

    const hasPhone = hasPhoneInContatos || hasPhoneInMain
    const hasEmail = hasEmailInContatos || hasEmailInMain

    // Foco principal do usuário: contatos sem telefone nem e-mail
    return !hasPhone || !hasEmail
  })

  // Lista com documento limpo e CRC
  const itensParaConsultar = semContato
    .map((c) => ({
      crc: c.CRC,
      documento: (c.CgcCpf || '').replace(/\D/g, ''),
      nome: c.Nome,
    }))
    .filter((it) => it.documento.length === 11 || it.documento.length === 14)

  const handleStart = async () => {
    if (itensParaConsultar.length === 0) {
      toast.error('Nenhum contribuinte selecionado possui CPF ou CNPJ válido para consulta.')
      return
    }

    setRunning(true)
    setErrorMessage(null)
    setResult(null)
    setCurrentProgress(10)

    try {
      // Processar em lotes de 20 para controle e feedback
      const BATCH_SIZE = 20
      let totalConsultados = 0
      let totalEnriquecidos = 0
      let totalSemRetorno = 0
      let totalErros = 0
      const todosResultados: any[] = []

      for (let i = 0; i < itensParaConsultar.length; i += BATCH_SIZE) {
        const chunk = itensParaConsultar.slice(i, i + BATCH_SIZE)
        const resp = await enriquecerViaAssertiva(chunk)

        if (!resp.sucesso) {
          if (resp.configPendente) {
            setErrorMessage(
              'Credenciais da Assertiva (ASSERTIVA_CLIENT_ID e ASSERTIVA_CLIENT_SECRET) não estão cadastradas nas variáveis de ambiente / cofre do sistema.',
            )
            toast.error('Configuração pendente', {
              description: 'Cadastre o Client ID e Client Secret da Assertiva no cofre.',
            })
            setRunning(false)
            return
          }
          throw new Error(resp.error || 'Falha ao consultar Assertiva')
        }

        if (resp.resumo) {
          totalConsultados += resp.resumo.totalConsultados
          totalEnriquecidos += resp.resumo.totalEnriquecidos
          totalSemRetorno += resp.resumo.totalSemRetorno
          totalErros += resp.resumo.totalErros
        }

        if (resp.resultados) {
          todosResultados.push(...resp.resultados)
        }

        const pct = Math.round(((i + chunk.length) / itensParaConsultar.length) * 100)
        setCurrentProgress(pct)
      }

      const consolidated: AssertivaEnriquecerResponse = {
        sucesso: true,
        resumo: {
          totalConsultados,
          totalEnriquecidos,
          totalSemRetorno,
          totalErros,
        },
        resultados: todosResultados,
      }

      setResult(consolidated)
      toast.success('Enriquecimento Assertiva concluído!', {
        description: `${totalEnriquecidos} enriquecidos, ${totalSemRetorno} sem retorno de dados.`,
      })
      onSuccess()
    } catch (err: any) {
      setErrorMessage(err.message || 'Erro desconhecido durante o enriquecimento.')
      toast.error('Erro no enriquecimento', { description: err.message })
    } finally {
      setRunning(false)
    }
  }

  const handleClose = () => {
    if (running) return
    setResult(null)
    setErrorMessage(null)
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[560px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            Enriquecimento via Assertiva
          </DialogTitle>
          <DialogDescription>
            Consulta direta na API da Assertiva (Localize CPF/CNPJ e Mais Telefones) para localizar
            telefones e e-mails de cadastros incompletos.
          </DialogDescription>
        </DialogHeader>

        {result ? (
          <div className="py-4 space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>

            <div className="text-center">
              <h3 className="text-lg font-bold text-slate-900">Enriquecimento Finalizado!</h3>
              <p className="text-xs text-muted-foreground mt-1">
                Os novos contatos foram gravados na base com origem <strong>"Assertiva"</strong>.
              </p>
            </div>

            <div className="grid grid-cols-4 gap-2 pt-2 text-center">
              <div className="p-3 bg-slate-50 border rounded-lg">
                <div className="text-xs text-muted-foreground">Consultados</div>
                <div className="text-xl font-bold text-slate-800">
                  {result.resumo?.totalConsultados || 0}
                </div>
              </div>
              <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg">
                <div className="text-xs text-emerald-700">Enriquecidos</div>
                <div className="text-xl font-bold text-emerald-700">
                  {result.resumo?.totalEnriquecidos || 0}
                </div>
              </div>
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-lg">
                <div className="text-xs text-amber-700">Sem Retorno</div>
                <div className="text-xl font-bold text-amber-700">
                  {result.resumo?.totalSemRetorno || 0}
                </div>
              </div>
              <div className="p-3 bg-rose-50 border border-rose-200 rounded-lg">
                <div className="text-xs text-rose-700">Erros</div>
                <div className="text-xl font-bold text-rose-700">
                  {result.resumo?.totalErros || 0}
                </div>
              </div>
            </div>

            <DialogFooter className="pt-2">
              <Button onClick={handleClose} className="w-full bg-primary">
                Concluir e Atualizar Tabela
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {/* Informações da Seleção */}
            <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-900 uppercase tracking-wide">
                  Contribuintes Selecionados
                </span>
                <Badge variant="outline" className="bg-white text-indigo-800 border-indigo-300">
                  {selectedContribuintes.length} selecionados
                </Badge>
              </div>

              <div className="text-xs text-slate-700 space-y-1">
                <div className="flex items-center justify-between">
                  <span>Sem telefone ou sem e-mail:</span>
                  <strong className="text-indigo-950 font-semibold">{semContato.length}</strong>
                </div>
                <div className="flex items-center justify-between">
                  <span>Com CPF/CNPJ válidos para consulta:</span>
                  <strong className="text-indigo-950 font-semibold">
                    {itensParaConsultar.length}
                  </strong>
                </div>
              </div>
            </div>

            {/* Aviso sobre credenciais e segurança */}
            <div className="p-3 bg-slate-50 border rounded-lg text-xs text-muted-foreground space-y-1">
              <div className="flex items-center gap-1.5 font-medium text-slate-800">
                <ShieldAlert className="w-4 h-4 text-primary" />
                Segurança e Autenticação
              </div>
              <p>
                A chamada é intermediada pela Edge Function segura do sistema. As credenciais
                (Client ID e Secret) ficam salvas exclusivamente no cofre de segredos da nuvem e
                nunca são expostas ao navegador.
              </p>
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
                    <Loader2 className="w-4 h-4 animate-spin text-indigo-600" />
                    Consultando Assertiva em lote...
                  </span>
                  <span>{currentProgress}%</span>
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
                disabled={running || itensParaConsultar.length === 0}
                className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
              >
                {running ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Processando...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    Consultar Assertiva ({itensParaConsultar.length})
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
