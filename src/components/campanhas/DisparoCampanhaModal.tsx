import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Badge } from '@/components/ui/badge'
import { Separator } from '@/components/ui/separator'
import {
  MessageSquare,
  Mail,
  Send,
  CheckCircle2,
  AlertTriangle,
  Play,
  Sparkles,
  Loader2,
  Image as ImageIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import {
  fetchTemplates,
  createAndStartCampanha,
  sendTestMessage,
  type WhatsAppTemplate,
  type EmailTemplate,
  type CampanhaFilterState,
} from '@/services/campanhas'
import { TemplateHeaderImageUploader } from '@/components/TemplateHeaderImageUploader'
import { TemplateAttachmentUploader } from '@/components/TemplateAttachmentUploader'
import { useAuth } from '@/hooks/use-auth'
import { Progress } from '@/components/ui/progress'
import {
  fetchCampanhaLoteState,
  cancelarDisparoLote,
  type CampanhaLoteState,
} from '@/services/campanha-lotes'

interface DisparoCampanhaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedCrcs: number[]
  totalTargetCount: number
  isAllSelected: boolean
  filters: CampanhaFilterState
  onSuccess: (campanhaId: string) => void
}

export function DisparoCampanhaModal({
  open,
  onOpenChange,
  selectedCrcs,
  totalTargetCount,
  isAllSelected,
  filters,
  onSuccess,
}: DisparoCampanhaModalProps) {
  const { user } = useAuth()
  const [canal, setCanal] = useState<'WhatsApp' | 'Email'>('WhatsApp')
  const [nomeCampanha, setNomeCampanha] = useState('')
  const [targetScope, setTargetScope] = useState<'selected' | 'all'>('selected')

  const [whatsappTemplates, setWhatsappTemplates] = useState<WhatsAppTemplate[]>([])
  const [emailTemplates, setEmailTemplates] = useState<EmailTemplate[]>([])
  const [selectedTemplateId, setSelectedTemplateId] = useState<string>('')
  const [customHeaderMediaUrl, setCustomHeaderMediaUrl] = useState<string>('')
  const [loadingTemplates, setLoadingTemplates] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  // Disparo em lotes
  const [disparosPorLote, setDisparosPorLote] = useState(100)
  const [intervaloMinutos, setIntervaloMinutos] = useState(5)
  const [loteState, setLoteState] = useState<CampanhaLoteState | null>(null)
  const [cancelando, setCancelando] = useState(false)
  const [activeCampanhaId, setActiveCampanhaId] = useState<string | null>(null)

  // Test send state
  const [testDestination, setTestDestination] = useState('')
  const [testName, setTestName] = useState('João da Silva')
  const [testing, setTesting] = useState(false)

  // Load templates whenever canal changes or modal opens
  useEffect(() => {
    if (!open) return
    setLoadingTemplates(true)
    fetchTemplates(canal)
      .then(({ data }) => {
        if (canal === 'WhatsApp') {
          const list = data as WhatsAppTemplate[]
          setWhatsappTemplates(list)
          // Default to refis_2026_geral if exists
          const defaultTpl = list.find((t) => t.nome_meta === 'refis_2026_geral') || list[0]
          if (defaultTpl) {
            setSelectedTemplateId(defaultTpl.id)
            setCustomHeaderMediaUrl(defaultTpl.header_media_url || '')
          }
        } else {
          const list = data as EmailTemplate[]
          setEmailTemplates(list)
          const defaultTpl =
            list.find((t) => t.nome === 'REFIS 2026 Geral' || t.nome === 'refis_2026_geral') ||
            list[0]
          if (defaultTpl) setSelectedTemplateId(defaultTpl.id)
        }
      })
      .finally(() => setLoadingTemplates(false))
  }, [canal, open])

  // Reset defaults when opening
  useEffect(() => {
    if (open) {
      const nowStr = new Date().toLocaleDateString('pt-BR')
      setNomeCampanha(`Campanha REFIS 2026 - ${nowStr}`)
      setTargetScope(isAllSelected || selectedCrcs.length === 0 ? 'all' : 'selected')
      setDisparosPorLote(100)
      setIntervaloMinutos(5)
      setLoteState(null)
      setActiveCampanhaId(null)
    }
  }, [open, isAllSelected, selectedCrcs.length])

  // Acompanhamento periódico do estado do lote após o disparo agendado
  useEffect(() => {
    if (!activeCampanhaId || !open) return
    let cancelado = false
    const tick = async () => {
      const state = await fetchCampanhaLoteState(activeCampanhaId)
      if (!cancelado) setLoteState(state)
    }
    tick()
    const timer = setInterval(tick, 10000)
    return () => {
      cancelado = true
      clearInterval(timer)
    }
  }, [activeCampanhaId, open])

  const handleCancelarLote = async () => {
    if (!activeCampanhaId) return
    setCancelando(true)
    const ok = await cancelarDisparoLote(activeCampanhaId)
    setCancelando(false)
    if (ok) {
      toast.success('Disparo cancelado. Os lotes seguintes não serão enviados.')
      setLoteState((prev) => (prev ? { ...prev, status: 'Cancelada' } : prev))
    } else {
      toast.error('Não foi possível cancelar o disparo em lotes.')
    }
  }

  const currentWhatsAppTemplate = whatsappTemplates.find((t) => t.id === selectedTemplateId)
  const currentEmailTemplate = emailTemplates.find((t) => t.id === selectedTemplateId)

  const handleSelectTemplate = (tplId: string) => {
    setSelectedTemplateId(tplId)
    if (canal === 'WhatsApp') {
      const t = whatsappTemplates.find((w) => w.id === tplId)
      setCustomHeaderMediaUrl(t?.header_media_url || '')
    }
  }

  const isImageHeader = canal === 'WhatsApp' && currentWhatsAppTemplate?.header_type === 'IMAGE'

  const activeImageHeaderUrl =
    canal === 'WhatsApp'
      ? customHeaderMediaUrl || currentWhatsAppTemplate?.header_media_url || ''
      : currentEmailTemplate?.cabecalho_url || ''

  const previewText =
    canal === 'WhatsApp'
      ? currentWhatsAppTemplate?.texto_completo || currentWhatsAppTemplate?.nome_meta || ''
      : currentEmailTemplate?.corpo || ''

  const previewSubject = canal === 'Email' ? currentEmailTemplate?.assunto || '' : ''

  const finalTargetCount = targetScope === 'all' ? totalTargetCount : selectedCrcs.length

  const handleTestSend = async () => {
    if (!testDestination) {
      toast.error(
        canal === 'WhatsApp' ? 'Informe o telefone para teste' : 'Informe o e-mail para teste',
      )
      return
    }
    if (!selectedTemplateId) {
      toast.error('Selecione um modelo de mensagem')
      return
    }

    setTesting(true)
    try {
      const { data, error } = await sendTestMessage({
        canal,
        templateId: selectedTemplateId,
        testDestination,
        testName: testName || 'Contribuinte Teste',
        headerMediaUrl: activeImageHeaderUrl || undefined,
        attachmentUrl:
          canal === 'Email' ? currentEmailTemplate?.attachment_url || undefined : undefined,
        attachmentName:
          canal === 'Email' ? currentEmailTemplate?.attachment_name || undefined : undefined,
        attachmentType:
          canal === 'Email' ? currentEmailTemplate?.attachment_type || undefined : undefined,
      })

      if (error) {
        toast.error(`Erro no teste: ${error.message}`)
      } else if (data?.success) {
        toast.success(data.message || 'Mensagem de teste enviada com sucesso!')
      } else {
        toast.error(data?.error || 'Falha ao enviar mensagem de teste')
      }
    } catch (err: any) {
      toast.error(`Erro: ${err.message}`)
    } finally {
      setTesting(false)
    }
  }

  const handleStartCampaign = async () => {
    if (!nomeCampanha.trim()) {
      toast.error('Informe um nome para a campanha')
      return
    }
    if (!selectedTemplateId) {
      toast.error('Selecione um modelo de mensagem')
      return
    }
    if (finalTargetCount === 0) {
      toast.error('Nenhum contribuinte selecionado para o disparo')
      return
    }

    setSubmitting(true)
    try {
      let targetCrcs = selectedCrcs
      if (targetScope === 'all') {
        // Fetch all matching CRCs using the filter
        const { fetchAllCampanhaCrcs } = await import('@/services/campanhas')
        targetCrcs = await fetchAllCampanhaCrcs(filters)
      }

      if (targetCrcs.length === 0) {
        toast.error('Nenhum contribuinte encontrado com os filtros aplicados')
        setSubmitting(false)
        return
      }

      const templateNome =
        canal === 'WhatsApp'
          ? currentWhatsAppTemplate?.nome_meta || 'refis_2026_geral'
          : currentEmailTemplate?.nome || 'REFIS 2026 Geral'

      const result = await createAndStartCampanha({
        nome: nomeCampanha.trim(),
        canal,
        templateId: selectedTemplateId,
        templateNome,
        mensagemPreview: previewText,
        selectedCrcs: targetCrcs,
        filtrosAplicados: {
          ...filters,
          header_media_url: activeImageHeaderUrl || undefined,
          attachment_url:
            canal === 'Email' ? currentEmailTemplate?.attachment_url || undefined : undefined,
          attachment_name:
            canal === 'Email' ? currentEmailTemplate?.attachment_name || undefined : undefined,
          attachment_type:
            canal === 'Email' ? currentEmailTemplate?.attachment_type || undefined : undefined,
        },
        userId: user?.id,
        disparosPorLote: Math.max(1, Number(disparosPorLote) || 100),
        intervaloMinutos: Math.max(0, Number(intervaloMinutos) || 0),
      })

      if (result.success && result.campanhaId) {
        toast.success(
          `Campanha agendada em lotes para ${targetCrcs.length} contribuinte(s)! Lote 1 envia em instantes.`,
        )
        setActiveCampanhaId(result.campanhaId)
        onSuccess(result.campanhaId)
      } else {
        toast.error(result.error || 'Erro ao iniciar campanha')
      }
    } catch (err: any) {
      toast.error(`Erro ao disparar campanha: ${err.message}`)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl max-h-[90vh] flex flex-col p-0 overflow-hidden">
        <DialogHeader className="p-6 pb-4 border-b">
          <div className="flex items-center gap-2">
            <Send className="w-5 h-5 text-primary" />
            <DialogTitle className="text-lg font-bold">Criar e Disparar Campanha</DialogTitle>
          </div>
          <DialogDescription>
            Envie comunicados em massa por WhatsApp ou E-mail para os contribuintes cadastrados.
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Nome e Canal */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase text-slate-600">Nome da Campanha</Label>
              <Input
                value={nomeCampanha}
                onChange={(e) => setNomeCampanha(e.target.value)}
                placeholder="Ex: Campanha REFIS 2026"
              />
            </div>

            <div className="space-y-2">
              <Label className="text-xs font-bold uppercase text-slate-600">Canal de Envio</Label>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={canal === 'WhatsApp' ? 'default' : 'outline'}
                  className="w-full flex items-center justify-center gap-2 h-10"
                  onClick={() => setCanal('WhatsApp')}
                >
                  <MessageSquare className="w-4 h-4 text-emerald-500" />
                  WhatsApp (Meta)
                </Button>
                <Button
                  type="button"
                  variant={canal === 'Email' ? 'default' : 'outline'}
                  className="w-full flex items-center justify-center gap-2 h-10"
                  onClick={() => setCanal('Email')}
                >
                  <Mail className="w-4 h-4 text-blue-500" />
                  E-mail (SMTP)
                </Button>
              </div>
            </div>
          </div>

          {/* Seleção do Público Alvo */}
          <div className="bg-slate-50 border rounded-lg p-4 space-y-3">
            <Label className="text-xs font-bold uppercase text-slate-700">
              Público-Alvo do Disparo
            </Label>
            <RadioGroup
              value={targetScope}
              onValueChange={(v) => setTargetScope(v as 'selected' | 'all')}
              className="grid grid-cols-1 md:grid-cols-2 gap-3"
            >
              <label
                htmlFor="target-selected"
                className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors bg-white ${
                  targetScope === 'selected'
                    ? 'border-primary ring-1 ring-primary'
                    : 'border-slate-200'
                }`}
              >
                <RadioGroupItem value="selected" id="target-selected" className="mt-0.5" />
                <div className="space-y-1">
                  <span className="font-semibold text-sm">Apenas selecionados no grid</span>
                  <p className="text-xs text-muted-foreground">
                    Enviar para os <strong className="text-slate-800">{selectedCrcs.length}</strong>{' '}
                    contribuintes marcados manualmente.
                  </p>
                </div>
              </label>

              <label
                htmlFor="target-all"
                className={`flex items-start gap-3 p-3 rounded-md border cursor-pointer transition-colors bg-white ${
                  targetScope === 'all' ? 'border-primary ring-1 ring-primary' : 'border-slate-200'
                }`}
              >
                <RadioGroupItem value="all" id="target-all" className="mt-0.5" />
                <div className="space-y-1">
                  <span className="font-semibold text-sm">Todos os contribuintes filtrados</span>
                  <p className="text-xs text-muted-foreground">
                    Enviar para todos os{' '}
                    <strong className="text-slate-800">{totalTargetCount}</strong> contribuintes que
                    atendem aos filtros atuais.
                  </p>
                </div>
              </label>
            </RadioGroup>

            <div className="flex items-center gap-2 text-xs text-amber-700 bg-amber-50 p-2.5 rounded border border-amber-200">
              <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
              <span>
                O sistema validará automaticamente os contatos. Disparos só ocorrerão para contatos
                válidos (
                {canal === 'WhatsApp' ? 'telefones com DDD válido' : 'endereços de e-mail válidos'}
                ).
              </span>
            </div>
          </div>

          {/* Disparo em Lotes */}
          <div className="bg-slate-50 border rounded-lg p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold uppercase text-slate-700">
                Disparo em Lotes (protege servidor da Meta e e-mail transacional)
              </Label>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <Label htmlFor="lote-quantidade" className="text-[11px] text-slate-600">
                  Quantidade de disparos por lote
                </Label>
                <Input
                  id="lote-quantidade"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  className="h-9 text-xs bg-white"
                  value={disparosPorLote}
                  onChange={(e) => setDisparosPorLote(Number(e.target.value))}
                  disabled={submitting}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="lote-intervalo" className="text-[11px] text-slate-600">
                  Intervalo entre lotes (minutos)
                </Label>
                <Input
                  id="lote-intervalo"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  className="h-9 text-xs bg-white"
                  value={intervaloMinutos}
                  onChange={(e) => setIntervaloMinutos(Number(e.target.value))}
                  disabled={submitting}
                />
              </div>
            </div>

            {loteState && (
              <div className="pt-2 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-slate-700">
                    Lote {Math.min(loteState.lote_atual + 1, loteState.total_lotes)} de{' '}
                    {loteState.total_lotes} ·{' '}
                    {loteState.status === 'Cancelada' ? (
                      <span className="text-red-600 font-semibold">Cancelada</span>
                    ) : loteState.status === 'Concluída' ? (
                      <span className="text-emerald-600 font-semibold">Concluída</span>
                    ) : (
                      <span className="text-primary font-semibold">{loteState.status}</span>
                    )}
                  </span>
                  <span className="text-slate-500 font-mono">
                    {loteState.disparos_enviados} enviados · {loteState.disparos_falha} falhas ·{' '}
                    {loteState.disparos_restantes} restantes
                  </span>
                </div>
                <Progress
                  value={
                    loteState.total_disparos > 0
                      ? Math.min(
                          100,
                          ((loteState.disparos_enviados + loteState.disparos_falha) /
                            loteState.total_disparos) *
                            100,
                        )
                      : 0
                  }
                />
                <div className="flex items-center justify-between">
                  <span className="text-[11px] text-muted-foreground">
                    {loteState.lotes_concluidos} de {loteState.total_lotes} lotes concluídos
                    {loteState.proximo_lote_em &&
                      loteState.status !== 'Concluída' &&
                      loteState.status !== 'Cancelada' &&
                      ` · próximo lote às ${new Date(loteState.proximo_lote_em).toLocaleTimeString('pt-BR')}`}
                  </span>
                  {loteState.status !== 'Concluída' && loteState.status !== 'Cancelada' && (
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                      disabled={cancelando}
                      onClick={handleCancelarLote}
                    >
                      {cancelando ? (
                        <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                      ) : (
                        <AlertTriangle className="w-3.5 h-3.5 mr-1" />
                      )}
                      Cancelar disparo
                    </Button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Seleção do Template */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-xs font-bold uppercase text-slate-600">
                Modelo de Mensagem ({canal})
              </Label>
              {loadingTemplates && (
                <Loader2 className="w-3.5 h-3.5 animate-spin text-muted-foreground" />
              )}
            </div>

            <Select value={selectedTemplateId} onValueChange={handleSelectTemplate}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um modelo..." />
              </SelectTrigger>
              <SelectContent>
                {canal === 'WhatsApp'
                  ? whatsappTemplates.map((tpl) => (
                      <SelectItem key={tpl.id} value={tpl.id}>
                        <div className="flex items-center gap-2">
                          <span>{tpl.nome_meta}</span>
                          {tpl.header_type === 'IMAGE' && (
                            <span className="text-[10px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded font-medium">
                              + Imagem
                            </span>
                          )}
                          {tpl.nome_meta === 'refis_2026_geral' ? '★ (Padrão REFIS 2026)' : ''}
                        </div>
                      </SelectItem>
                    ))
                  : emailTemplates.map((tpl) => (
                      <SelectItem key={tpl.id} value={tpl.id}>
                        {tpl.nome} {tpl.nome === 'REFIS 2026 Geral' ? '★ (Padrão REFIS 2026)' : ''}
                      </SelectItem>
                    ))}
              </SelectContent>
            </Select>
          </div>

          {/* Configuração de Imagem do Cabeçalho se o template exigir */}
          {isImageHeader && (
            <div className="p-4 bg-blue-50/70 border border-blue-200 rounded-lg space-y-3">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-blue-700" />
                <Label className="text-xs font-bold uppercase text-blue-900">
                  Cabeçalho com Imagem (IMAGE Header)
                </Label>
              </div>
              <p className="text-xs text-blue-800">
                Este modelo exige uma imagem de cabeçalho na Meta. Você pode usar a imagem padrão
                cadastrada no template ou fazer upload de uma nova imagem armazenada no Supabase
                Storage:
              </p>
              <div className="space-y-1">
                <TemplateHeaderImageUploader
                  value={customHeaderMediaUrl}
                  onChange={(url) => setCustomHeaderMediaUrl(url)}
                  disabled={submitting}
                />
              </div>
            </div>
          )}

          {/* Visualização da Mensagem */}
          <div className="space-y-2">
            <Label className="text-xs font-bold uppercase text-slate-600">Preview do Modelo</Label>

            {canal === 'Email' && previewSubject && (
              <div className="p-2.5 bg-slate-100 rounded text-xs font-semibold text-slate-800 border">
                Assunto: {previewSubject}
              </div>
            )}

            {/* Imagem do cabeçalho no preview se houver */}
            {activeImageHeaderUrl && (
              <div className="border rounded-t-lg bg-slate-100 p-2 flex items-center justify-center border-b-0">
                <img
                  src={activeImageHeaderUrl}
                  alt="Cabeçalho da mensagem"
                  className="max-h-40 rounded object-contain"
                  onError={(e) => {
                    ;(e.currentTarget as HTMLElement).style.display = 'none'
                  }}
                />
              </div>
            )}

            <div
              className={`bg-slate-900 text-slate-100 p-4 ${activeImageHeaderUrl ? 'rounded-b-lg' : 'rounded-lg'} text-xs leading-relaxed font-mono whitespace-pre-wrap max-h-56 overflow-y-auto border border-slate-700`}
            >
              {previewText || 'Nenhum modelo selecionado.'}
            </div>

            {canal === 'Email' &&
              currentEmailTemplate?.cta_buttons &&
              Array.isArray(currentEmailTemplate.cta_buttons) &&
              currentEmailTemplate.cta_buttons.length > 0 && (
                <div className="p-3 bg-emerald-50/70 border border-emerald-200 rounded-lg space-y-2">
                  <div className="text-[11px] font-semibold text-emerald-800 uppercase tracking-wide">
                    Botão(ões) de Ação no E-mail (CTA)
                  </div>
                  <div className="flex flex-wrap gap-2 justify-center py-1">
                    {currentEmailTemplate.cta_buttons.map((btn, idx) => (
                      <a
                        key={idx}
                        href={btn.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-xs rounded-md shadow-xs transition-colors"
                      >
                        <span>{btn.label}</span>
                      </a>
                    ))}
                  </div>
                </div>
              )}

            {canal === 'Email' &&
              currentEmailTemplate?.tem_anexo &&
              currentEmailTemplate?.attachment_url && (
                <div className="flex items-center gap-2 p-2 bg-slate-50 border rounded text-xs text-slate-700">
                  <span className="font-semibold flex items-center gap-1">📎 Anexo incluído:</span>
                  <span className="truncate">
                    {currentEmailTemplate.attachment_name || 'arquivo'}
                  </span>
                </div>
              )}

            {canal === 'WhatsApp' && (
              <div className="flex gap-2 flex-wrap pt-1">
                <Badge
                  variant="outline"
                  className="bg-emerald-50 text-emerald-700 border-emerald-300"
                >
                  Botão 1: Pagar Agora com desconto!
                </Badge>
                <Badge
                  variant="outline"
                  className="bg-emerald-50 text-emerald-700 border-emerald-300"
                >
                  Botão 2: Quero Parcelar!
                </Badge>
              </div>
            )}
          </div>

          {/* Teste de Envio Rápido */}
          <div className="border rounded-lg p-4 bg-slate-50/70 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5 text-xs font-bold uppercase text-slate-700">
                <Sparkles className="w-4 h-4 text-primary" />
                <span>Testar Envio Individual</span>
              </div>
              <span className="text-[11px] text-muted-foreground">
                Envie uma mensagem de teste para você
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-4 space-y-1">
                <Label className="text-[11px] text-slate-600">Nome de Teste</Label>
                <Input
                  className="h-8 text-xs bg-white"
                  value={testName}
                  onChange={(e) => setTestName(e.target.value)}
                  placeholder="Nome do contribuinte"
                />
              </div>
              <div className="sm:col-span-5 space-y-1">
                <Label className="text-[11px] text-slate-600">
                  {canal === 'WhatsApp' ? 'Telefone / WhatsApp' : 'E-mail de Teste'}
                </Label>
                <Input
                  className="h-8 text-xs bg-white"
                  value={testDestination}
                  onChange={(e) => setTestDestination(e.target.value)}
                  placeholder={canal === 'WhatsApp' ? '14999999999' : 'seu-email@dominio.com'}
                />
              </div>
              <div className="sm:col-span-3 flex items-end">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="w-full h-8 text-xs bg-white"
                  disabled={testing}
                  onClick={handleTestSend}
                >
                  {testing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin mr-1" />
                  ) : (
                    <Play className="w-3.5 h-3.5 mr-1 text-primary" />
                  )}
                  Enviar Teste
                </Button>
              </div>
            </div>
          </div>
        </div>

        <DialogFooter className="p-4 border-t bg-slate-50 flex items-center justify-between">
          <div className="text-xs text-slate-600 font-medium">
            Total a disparar: <strong className="text-primary text-sm">{finalTargetCount}</strong>{' '}
            destinatário(s)
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button
              size="sm"
              disabled={submitting || finalTargetCount === 0}
              onClick={handleStartCampaign}
              className="bg-primary hover:bg-primary/90 text-white"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Iniciando...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4 mr-2" />
                  {loteState
                    ? 'Campanha agendada'
                    : `Agendar em Lotes (${Math.ceil(finalTargetCount / Math.max(1, Number(disparosPorLote) || 100))} lote(s))`}
                </>
              )}
            </Button>
          </div>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
