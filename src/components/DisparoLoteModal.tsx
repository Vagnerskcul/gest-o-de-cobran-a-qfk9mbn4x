import { useState, useEffect } from 'react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetTrigger,
  SheetFooter,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase/client'
import { Loader2, Send, MessageSquare, Mail, Layers, Briefcase } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'
import { createAndStartCampanha } from '@/services/campanhas'

interface DisparoLoteModalProps {
  carteiraId: string
  selectedIds: number[]
  onSuccess?: () => void
}

export function DisparoLoteModal({ carteiraId, selectedIds, onSuccess }: DisparoLoteModalProps) {
  const [open, setOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [tipoDisparo, setTipoDisparo] = useState<'WhatsApp' | 'Email' | 'SMS'>('WhatsApp')
  const [destinatario, setDestinatario] = useState<string>('principal')
  const [filtroContatos, setFiltroContatos] = useState<string>('todos')
  const [agrupamento, setAgrupamento] = useState<'guia' | 'cadastro'>('guia')

  const [templates, setTemplates] = useState<any[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState<string>('')
  const [isScheduled, setIsScheduled] = useState(false)
  const [scheduledDate, setScheduledDate] = useState('')
  const [carteiraNome, setCarteiraNome] = useState('')

  const navigate = useNavigate()

  useEffect(() => {
    if (carteiraId) {
      supabase
        .from('carteiras')
        .select('nome')
        .eq('id', carteiraId)
        .single()
        .then(({ data }) => {
          if (data?.nome) setCarteiraNome(data.nome)
        })
    }
  }, [carteiraId])

  useEffect(() => {
    if (open) {
      loadTemplates()
    } else {
      setSelectedTemplate('')
      setIsScheduled(false)
      setScheduledDate('')
    }
  }, [open, tipoDisparo])

  const loadTemplates = async () => {
    let table = ''
    if (tipoDisparo === 'WhatsApp') table = 'whatsapp_templates'
    else if (tipoDisparo === 'Email') table = 'email_templates'
    else if (tipoDisparo === 'SMS') table = 'sms_templates'

    const { data } = await supabase.from(table as any).select('*')
    setTemplates(data || [])
    setSelectedTemplate('')
  }

  const handleDisparar = async () => {
    if (selectedIds.length === 0) return
    if (!selectedTemplate) {
      toast.error('Selecione um modelo de mensagem.')
      return
    }
    if (isScheduled && !scheduledDate) {
      toast.error('Informe a data e hora do agendamento.')
      return
    }

    setSending(true)
    try {
      // 1) Translate Guia IDs to Parcela IDs because actions operate on Parcelas
      const parcelasIds: number[] = []
      const chunkSize = 500
      for (let i = 0; i < selectedIds.length; i += chunkSize) {
        const chunk = selectedIds.slice(i, i + chunkSize)
        const { data: debitos } = await supabase
          .from('Debitos')
          .select('IdParcela')
          .in('IdGuia', chunk)
        if (debitos) {
          parcelasIds.push(...debitos.map((d: any) => d.IdParcela))
        }
      }

      if (parcelasIds.length === 0) {
        throw new Error('Nenhuma parcela encontrada para os guias selecionados.')
      }

      const { data: acao, error: acaoError } = await supabase
        .from('acoes_carteira')
        .insert({
          carteira_id: carteiraId,
          tipo_acao: tipoDisparo,
          status: isScheduled ? 'Agendada' : 'Em Andamento',
          data_agendada: isScheduled ? scheduledDate : null,
          template_id: selectedTemplate,
        } as any)
        .select()
        .single()

      if (acaoError || !acao) throw new Error('Erro ao registrar ação.')

      // Insert into acao_debitos in chunks
      const acaoDebitos = parcelasIds.map((id) => ({ acao_id: acao.id, debito_id: id }))
      for (let i = 0; i < acaoDebitos.length; i += chunkSize) {
        const { error: adError } = await supabase
          .from('acao_debitos')
          .insert(acaoDebitos.slice(i, i + chunkSize))
        if (adError) console.error(adError)
      }

      // Obter o template selecionado para detalhes
      const tmplObj = templates.find((t) => t.id === selectedTemplate)
      const templateNome = tmplObj?.nome || tmplObj?.nome_meta || 'Template'
      const { data: userData } = await supabase.auth.getUser()

      // Registrar também na auditoria de campanhas com tipo_remessa = 'Cobranca_Carteira'
      // para manter o histórico unificado mas visualmente separado conforme pedido pelo usuário
      const dateStr = new Date().toLocaleDateString('pt-BR')
      await supabase.from('campanhas').insert({
        nome: `Cobrança - ${carteiraNome || 'Carteira'} (${dateStr})`,
        canal: tipoDisparo === 'Email' ? 'Email' : 'WhatsApp',
        template_id: selectedTemplate,
        template_nome: templateNome,
        mensagem_preview:
          tmplObj?.corpo_texto ||
          tmplObj?.conteudo_html ||
          `Cobrança de carteira - ${parcelasIds.length} débitos`,
        total_selecionados: parcelasIds.length,
        total_processados: 0,
        total_enviados: 0,
        total_falhas: 0,
        total_sem_contato: 0,
        status: isScheduled ? 'Agendada' : 'Processando',
        filtros_aplicados: {
          origem: 'Cobranca_Carteira',
          carteira_id: carteiraId,
          tipo_destinatario: destinatario,
          filtro_contatos: filtroContatos,
          agrupamento: agrupamento,
        },
        user_id: userData?.user?.id || null,
        tipo_remessa: 'Cobranca_Carteira',
        carteira_id: carteiraId,
      } as any)

      if (!isScheduled) {
        const { error: funcError } = await supabase.functions.invoke('typebot-webhook', {
          body: {
            actionId: acao.id,
            carteiraId,
            selectedIds: parcelasIds, // Webhook expects parcelas IDs
            tipoAcao: tipoDisparo,
            destinatario: destinatario,
            filtroContatos: filtroContatos,
            agrupamento: agrupamento,
            tipoRemessa: 'Cobranca_Carteira',
          },
        })
        if (funcError) throw funcError
      }

      toast.success(
        `Cobrança de carteira ${isScheduled ? 'agendada' : 'iniciada'} com sucesso! (${selectedIds.length} débitos)`,
      )
      setOpen(false)
      if (onSuccess) onSuccess()
      navigate(`/disparos?carteiraId=${carteiraId}`)
    } catch (err: any) {
      toast.error('Falha ao processar o disparo', { description: err.message })
    } finally {
      setSending(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button
          disabled={selectedIds.length === 0}
          className="gap-2 bg-primary hover:bg-primary/90 font-semibold"
        >
          <Briefcase className="w-4 h-4" /> Disparar Cobrança ({selectedIds.length})
        </Button>
      </SheetTrigger>
      <SheetContent className="sm:max-w-[500px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle className="flex items-center gap-2">
            <Briefcase className="w-5 h-5 text-indigo-600" />
            Cobrança de Carteira
          </SheetTitle>
          <SheetDescription>
            Disparo de mensagens direcionado aos contatos dos devedores vinculados à carteira{' '}
            <strong>{carteiraNome || ''}</strong> ({selectedIds.length} débitos selecionados).
          </SheetDescription>
        </SheetHeader>

        <div className="py-6 space-y-6">
          <div className="space-y-3">
            <Label>Canal de Envio</Label>
            <Tabs defaultValue="WhatsApp" onValueChange={(v) => setTipoDisparo(v as any)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="WhatsApp" className="flex items-center gap-2 text-xs">
                  <MessageSquare className="w-3.5 h-3.5" /> WhatsApp
                </TabsTrigger>
                <TabsTrigger value="Email" className="flex items-center gap-2 text-xs">
                  <Mail className="w-3.5 h-3.5" /> E-mail
                </TabsTrigger>
                <TabsTrigger value="SMS" className="flex items-center gap-2 text-xs">
                  <MessageSquare className="w-3.5 h-3.5" /> SMS
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="space-y-3 pt-2">
            <Label>Modelo de Mensagem</Label>
            <Select value={selectedTemplate} onValueChange={setSelectedTemplate}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um modelo..." />
              </SelectTrigger>
              <SelectContent>
                {templates.map((t) => (
                  <SelectItem key={t.id} value={t.id}>
                    {t.nome || t.nome_meta}
                  </SelectItem>
                ))}
                {templates.length === 0 && (
                  <SelectItem value="none" disabled>
                    Nenhum modelo cadastrado
                  </SelectItem>
                )}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3 pt-2">
            <Label>Regra de Destinatários</Label>
            <RadioGroup defaultValue="principal" onValueChange={(v) => setDestinatario(v as any)}>
              <div className="flex flex-col gap-2">
                <div className="flex items-start space-x-3 border p-3 rounded-md bg-white">
                  <RadioGroupItem value="principal" id="r-principal" className="mt-1" />
                  <Label htmlFor="r-principal" className="flex flex-col cursor-pointer">
                    <span className="font-medium text-slate-800">Apenas Contato Principal</span>
                    <span className="text-xs text-muted-foreground font-normal mt-0.5">
                      Envia apenas para o titular atual principal do débito.
                    </span>
                  </Label>
                </div>
                <div className="flex items-start space-x-3 border p-3 rounded-md bg-white">
                  <RadioGroupItem value="todos_ativos" id="r-todos-ativos" className="mt-1" />
                  <Label htmlFor="r-todos-ativos" className="flex flex-col cursor-pointer">
                    <span className="font-medium text-slate-800">
                      Todos os Contribuintes Ativos
                    </span>
                    <span className="text-xs text-muted-foreground font-normal mt-0.5">
                      Envia para todos os contatos ativos vinculados.
                    </span>
                  </Label>
                </div>
                <div className="flex items-start space-x-3 border p-3 rounded-md bg-white">
                  <RadioGroupItem value="todos_com_saida" id="r-todos-com-saida" className="mt-1" />
                  <Label htmlFor="r-todos-com-saida" className="flex flex-col cursor-pointer">
                    <span className="font-medium text-slate-800">Ativos + Saídas no Exercício</span>
                    <span className="text-xs text-muted-foreground font-normal mt-0.5">
                      Envia também para proprietários antigos ligados ao exercício do tributo.
                    </span>
                  </Label>
                </div>
                <div className="flex items-start space-x-3 border p-3 rounded-md bg-white">
                  <RadioGroupItem
                    value="apenas_compromissarios"
                    id="r-compromissarios"
                    className="mt-1"
                  />
                  <Label htmlFor="r-compromissarios" className="flex flex-col cursor-pointer">
                    <span className="font-medium text-slate-800">Apenas Compromissários</span>
                    <span className="text-xs text-muted-foreground font-normal mt-0.5">
                      Envia somente aos registros identificados como compromissários.
                    </span>
                  </Label>
                </div>
              </div>
            </RadioGroup>
          </div>

          <div className="space-y-3 pt-2">
            <Label>Filtro de Contatos</Label>
            <Select value={filtroContatos} onValueChange={setFiltroContatos}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione um filtro..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="contribuinte">Somente Contribuinte</SelectItem>
                <SelectItem value="conjuge">Contribuinte + Cônjuge</SelectItem>
                <SelectItem value="socios">Contribuinte + Sócios</SelectItem>
                <SelectItem value="parentes">Contribuinte + Outros Parentes</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-3 pt-2">
            <Label>Agrupamento do Envio</Label>
            <RadioGroup value={agrupamento} onValueChange={(v) => setAgrupamento(v as any)}>
              <div className="flex flex-col gap-2">
                <div className="flex items-start space-x-3 border p-3 rounded-md bg-white">
                  <RadioGroupItem value="guia" id="r-agrup-guia" className="mt-1" />
                  <Label htmlFor="r-agrup-guia" className="flex flex-col cursor-pointer">
                    <span className="font-medium text-slate-800">Por Guia (Tradicional)</span>
                    <span className="text-xs text-muted-foreground font-normal mt-0.5">
                      Gera um envio separado para cada guia de arrecadação.
                    </span>
                  </Label>
                </div>
                <div className="flex items-start space-x-3 border p-3 rounded-md bg-white">
                  <RadioGroupItem value="cadastro" id="r-agrup-cadastro" className="mt-1" />
                  <Label htmlFor="r-agrup-cadastro" className="flex flex-col cursor-pointer">
                    <span className="font-medium text-slate-800">Por Cadastro (Imóvel/Físico)</span>
                    <span className="text-xs text-muted-foreground font-normal mt-0.5">
                      Consolida as guias do mesmo cadastro em um único envio.
                    </span>
                  </Label>
                </div>
              </div>
            </RadioGroup>
          </div>

          <div className="space-y-3 pt-4 border-t border-border">
            <Label>Momento do Envio</Label>
            <RadioGroup
              value={isScheduled ? 'agendar' : 'imediato'}
              onValueChange={(v) => setIsScheduled(v === 'agendar')}
              className="flex flex-col gap-2"
            >
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="imediato" id="r-imediato-lote" />
                <Label htmlFor="r-imediato-lote" className="cursor-pointer">
                  Enviar Imediatamente
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="agendar" id="r-agendar-lote" />
                <Label htmlFor="r-agendar-lote" className="cursor-pointer">
                  Agendar Envio
                </Label>
              </div>
            </RadioGroup>

            {isScheduled && (
              <div className="mt-3 space-y-1.5 bg-slate-50 p-3 rounded border border-border">
                <Label className="text-xs">Data e Hora</Label>
                <Input
                  type="datetime-local"
                  value={scheduledDate}
                  onChange={(e) => setScheduledDate(e.target.value)}
                />
              </div>
            )}
          </div>
        </div>

        <SheetFooter>
          <div className="flex justify-end gap-2 w-full pt-4 border-t">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={sending}>
              Cancelar
            </Button>
            <Button onClick={handleDisparar} disabled={sending || !selectedTemplate}>
              {sending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              Confirmar Disparos
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
