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
  AlertTriangle,
  Phone,
  Mail,
  ShieldAlert,
  Coins,
  Skull,
  UserCheck,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  enriquecerViaAssertiva,
  consultarMaisTelefonesManual,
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
  const isIndividual = Boolean(contribuinte)

  const [running, setRunning] = useState(false)
  const [runningMaisTels, setRunningMaisTels] = useState(false)
  const [currentProgress, setCurrentProgress] = useState(0)
  const [result, setResult] = useState<AssertivaEnriquecerResponse | null>(null)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)
  const [maisTelsAlert, setMaisTelsAlert] = useState<string | null>(null)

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

    return !hasPhone || !hasEmail
  })

  // Lista com documento limpo e CRC
  const itensParaConsultar = (isIndividual ? listaAlvo : semContato)
    .map((c) => ({
      crc: c.CRC,
      documento: (c.CgcCpf || '').replace(/\D/g, ''),
      nome: c.Nome,
    }))
    .filter((it) => it.documento.length === 11 || it.documento.length === 14)

  const protocoloExistente =
    contribuinte?.assertiva_ultimo_protocolo || result?.resultados?.[0]?.protocolo || undefined

  // Início do enriquecimento padrão (LocalizeCPF / LocalizeCNPJ)
  const handleStart = async () => {
    if (itensParaConsultar.length === 0) {
      toast.error('Nenhum contribuinte selecionado possui CPF ou CNPJ válido para consulta.')
      return
    }

    setRunning(true)
    setErrorMessage(null)
    setResult(null)
    setMaisTelsAlert(null)
    setCurrentProgress(10)

    try {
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
              'Credenciais da Assertiva (ASSERTIVA_CLIENT_ID e ASSERTIVA_CLIENT_SECRET) não estão cadastradas no cofre do sistema.',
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
        description: `${totalEnriquecidos} enriquecidos com sucesso.`,
      })
      onSuccess()
    } catch (err: any) {
      setErrorMessage(err.message || 'Erro desconhecido durante o enriquecimento.')
      toast.error('Erro no enriquecimento', { description: err.message })
    } finally {
      setRunning(false)
    }
  }

  // Ação manual MaisTelefones (REGRA 1 e 3: somente manual, aviso de custo, origem 'Assertiva - MaisTelefones')
  const handleMaisTelefonesManual = async () => {
    if (!contribuinte) return
    const doc = (contribuinte.CgcCpf || '').replace(/\D/g, '')
    const proto = protocoloExistente

    if (!doc || !proto) {
      toast.error(
        'A consulta MaisTelefones exige que o contribuinte já tenha sido consultado no Localize para gerar o protocolo.',
      )
      return
    }

    setRunningMaisTels(true)
    setMaisTelsAlert(null)

    try {
      const resp = await consultarMaisTelefonesManual({
        crc: contribuinte.CRC,
        documento: doc,
        protocolo: proto,
        nome: contribuinte.Nome,
      })

      if (!resp.sucesso) {
        throw new Error(resp.error || 'Falha ao executar consulta MaisTelefones.')
      }

      const gravados = resp.gravados || { novosTelefones: [], novosEmails: [] }
      const totalNovos =
        (gravados.novosTelefones?.length || 0) + (gravados.novosEmails?.length || 0)

      setMaisTelsAlert(
        totalNovos > 0
          ? `MaisTelefones obteve ${gravados.novosTelefones.length} novo(s) telefone(s) e ${gravados.novosEmails.length} novo(s) e-mail(s) com origem 'Assertiva - MaisTelefones'.`
          : 'Consulta MaisTelefones concluída, porém nenhum contato novo foi adicionado.',
      )

      toast.success('Consulta MaisTelefones concluída!', {
        description: `${gravados.novosTelefones.length} novos telefones gravados na base.`,
      })
      onSuccess()
    } catch (err: any) {
      toast.error('Erro em MaisTelefones', { description: err.message })
      setMaisTelsAlert(`Erro: ${err.message}`)
    } finally {
      setRunningMaisTels(false)
    }
  }

  const handleClose = () => {
    if (running || runningMaisTels) return
    setResult(null)
    setErrorMessage(null)
    setMaisTelsAlert(null)
    onOpenChange(false)
  }

  // Verificar se há alertas cadastrais no resultado ou no contribuinte
  const primeiroResultado = result?.resultados?.[0]
  const temDivergencia = Boolean(
    primeiroResultado?.divergenciaNome || contribuinte?.assertiva_divergencia_nome,
  )
  const temObito = Boolean(primeiroResultado?.obitoProvavel || contribuinte?.obito_provavel)
  const situacao = primeiroResultado?.situacaoCadastral || contribuinte?.situacao_cadastral

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="sm:max-w-[580px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Sparkles className="w-5 h-5 text-indigo-600" />
            Enriquecimento Assertiva
          </DialogTitle>
          <DialogDescription>
            {isIndividual ? (
              <>
                Consulta direta de <strong>{contribuinte?.Nome || 'Contribuinte'}</strong> na API
                Localize da Assertiva para localizar telefones celulares, fixos e e-mails.
              </>
            ) : (
              <>
                Consulta em lote na API da Assertiva (Localize CPF/CNPJ) para enriquecer cadastros
                com telefones móveis, fixos e dados cadastrais.
              </>
            )}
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
                Contatos gravados na base com origem <strong>"Assertiva"</strong>.
              </p>
            </div>

            {/* Alertas Cadastrais se houver divergência / óbito / irregularidade (REGRA 4) */}
            {(temDivergencia || temObito || (situacao && situacao.toLowerCase() !== 'regular')) && (
              <div className="p-3 bg-amber-50 border border-amber-300 rounded-lg text-xs space-y-1.5 text-amber-900">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                  Alerta Cadastral Detectado pela Assertiva
                </div>
                {temObito && (
                  <div className="flex items-center gap-1.5 text-rose-700 font-medium">
                    <Skull className="w-3.5 h-3.5" />
                    <strong>Óbito provável detectado</strong> no cadastro da Receita/Assertiva!
                  </div>
                )}
                {situacao && (
                  <div>
                    Situação Cadastral: <strong className="font-semibold">{situacao}</strong>
                  </div>
                )}
                {temDivergencia && (
                  <div className="text-amber-800">
                    {contribuinte?.assertiva_divergencia_nome ||
                      `Divergência detectada entre o nome local e o cadastrado na base oficial da Assertiva.`}
                  </div>
                )}
              </div>
            )}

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

            {/* SE FOR INDIVIDUAL: Oferecer a AÇÃO MANUAL SEPARADA MaisTelefones (REGRA 1) */}
            {isIndividual && (protocoloExistente || primeiroResultado?.protocolo) && (
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg text-xs space-y-2 mt-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 font-semibold text-slate-800">
                    <Coins className="w-4 h-4 text-amber-600" />
                    Ação Manual: MaisTelefones
                  </div>
                  <Badge
                    variant="outline"
                    className="text-[10px] bg-amber-50 text-amber-800 border-amber-300"
                  >
                    Tarifa adicional por consulta
                  </Badge>
                </div>
                <p className="text-muted-foreground">
                  Deseja aprofundar a busca deste contribuinte? O serviço{' '}
                  <strong>MaisTelefones</strong> gera uma cobrança adicional na sua conta Assertiva
                  e busca contatos vinculados e adicionais (origem:{' '}
                  <em>Assertiva - MaisTelefones</em>).
                </p>
                {maisTelsAlert && (
                  <div className="p-2 bg-indigo-50 border border-indigo-200 rounded text-indigo-900 font-medium">
                    {maisTelsAlert}
                  </div>
                )}
                <div className="pt-1 flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleMaisTelefonesManual}
                    disabled={runningMaisTels}
                    className="text-xs border-amber-300 text-amber-900 bg-amber-50/60 hover:bg-amber-100"
                  >
                    {runningMaisTels ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />
                        Consultando MaisTelefones...
                      </>
                    ) : (
                      <>
                        <Coins className="w-3.5 h-3.5 mr-1.5 text-amber-600" />
                        Executar MaisTelefones (Manual)
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button onClick={handleClose} className="w-full bg-primary">
                Concluir e Atualizar
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <div className="space-y-4 py-2">
            {/* Informações da Seleção */}
            <div className="p-3 bg-indigo-50/70 border border-indigo-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-indigo-900 uppercase tracking-wide">
                  {isIndividual ? 'Contribuinte Alvo' : 'Contribuintes Selecionados'}
                </span>
                <Badge variant="outline" className="bg-white text-indigo-800 border-indigo-300">
                  {listaAlvo.length} {listaAlvo.length === 1 ? 'cadastro' : 'cadastros'}
                </Badge>
              </div>

              {isIndividual ? (
                <div className="text-xs text-slate-700 space-y-1">
                  <div>
                    Nome:{' '}
                    <strong className="font-semibold text-slate-900">{contribuinte?.Nome}</strong>
                  </div>
                  <div>
                    CPF/CNPJ: <strong className="font-mono">{contribuinte?.CgcCpf || 'N/I'}</strong>
                  </div>
                  {protocoloExistente && (
                    <div className="text-muted-foreground text-[11px]">
                      Último Protocolo Assertiva:{' '}
                      <code className="font-mono">{protocoloExistente}</code>
                    </div>
                  )}
                </div>
              ) : (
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
              )}
            </div>

            {/* Aviso sobre regras de fluxo e custo (REGRA 1) */}
            <div className="p-3 bg-slate-50 border rounded-lg text-xs text-muted-foreground space-y-1.5">
              <div className="flex items-center gap-1.5 font-medium text-slate-800">
                <ShieldAlert className="w-4 h-4 text-primary" />
                Fluxo Seguro e Controle de Custos
              </div>
              <p>
                O fluxo padrão de enriquecimento executa{' '}
                <strong>apenas LocalizeCPF / LocalizeCNPJ</strong>. A consulta{' '}
                <em>MaisTelefones</em> nunca é executada automaticamente e nunca é disparada em
                lote, preservando o saldo e a previsibilidade de custos.
              </p>
            </div>

            {/* Bloco discreto para MaisTelefones caso o contribuinte já tenha protocolo (REGRA 1) */}
            {isIndividual && protocoloExistente && (
              <div className="p-3 bg-amber-50/50 border border-amber-200 rounded-lg text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-amber-900 flex items-center gap-1.5">
                    <Coins className="w-3.5 h-3.5 text-amber-600" />
                    MaisTelefones Disponível (Ação Manual)
                  </span>
                  <Badge
                    variant="outline"
                    className="text-[10px] border-amber-300 text-amber-800 bg-white"
                  >
                    Custo por consulta
                  </Badge>
                </div>
                <p className="text-slate-600 text-[11px]">
                  Este cadastro já possui o protocolo da última consulta Localize. Se desejar buscar
                  números adicionais agora:
                </p>
                {maisTelsAlert && (
                  <div className="p-2 bg-indigo-50 border border-indigo-200 rounded text-indigo-900 font-medium">
                    {maisTelsAlert}
                  </div>
                )}
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={handleMaisTelefonesManual}
                    disabled={runningMaisTels || running}
                    className="text-xs border-amber-300 text-amber-900 bg-white hover:bg-amber-100"
                  >
                    {runningMaisTels ? (
                      <>
                        <Loader2 className="w-3 h-3 mr-1.5 animate-spin" />
                        Consultando...
                      </>
                    ) : (
                      <>
                        <Coins className="w-3 h-3 mr-1.5 text-amber-600" />
                        Executar MaisTelefones Manual
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}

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
                    Consultando Localize na Assertiva...
                  </span>
                  <span>{currentProgress}%</span>
                </div>
                <Progress value={currentProgress} className="h-2" />
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={handleClose} disabled={running || runningMaisTels}>
                Cancelar
              </Button>
              <Button
                onClick={handleStart}
                disabled={running || runningMaisTels || itensParaConsultar.length === 0}
                className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white font-semibold"
              >
                {running ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Consultando...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-4 h-4" />
                    {isIndividual
                      ? 'Consultar Assertiva (Localize)'
                      : `Consultar Assertiva (${itensParaConsultar.length})`}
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
