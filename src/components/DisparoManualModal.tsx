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
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Input } from '@/components/ui/input'
import { supabase } from '@/lib/supabase/client'
import { Loader2, Send, Phone, Mail, MessageSquare, Filter } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'

interface DisparoManualModalProps {
  debitoId: number
  carteiraId: string
  contribuinteCrc: number
  contribuinteNome: string
  trigger?: React.ReactNode
  defaultTab: 'WhatsApp' | 'Email' | 'SMS'
}

export function DisparoManualModal({
  debitoId,
  carteiraId,
  contribuinteCrc,
  contribuinteNome,
  trigger,
  defaultTab,
}: DisparoManualModalProps) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)

  const [contatosDisponiveis, setContatosDisponiveis] = useState<{ valor: string; tipo: string }[]>(
    [],
  )
  const [selectedContatos, setSelectedContatos] = useState<string[]>([])

  const [templates, setTemplates] = useState<any[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState<string>('')

  const [isScheduled, setIsScheduled] = useState(false)
  const [scheduledDate, setScheduledDate] = useState('')

  const navigate = useNavigate()

  useEffect(() => {
    if (open) {
      loadData()
    } else {
      setSelectedContatos([])
      setSelectedTemplate('')
      setIsScheduled(false)
      setScheduledDate('')
    }
  }, [open, contribuinteCrc, defaultTab])

  const loadData = async () => {
    setLoading(true)
    try {
      const { data: contribuinte } = await supabase
        .from('Contribuintes')
        .select('Telefones, Email')
        .eq('CRC', contribuinteCrc)
        .single()
      const { data: contatos } = await supabase
        .from('contatos')
        .select('*')
        .eq('contribuinte_crc', contribuinteCrc)

      const items = new Map<string, string>()

      contatos?.forEach((c) => {
        if (defaultTab === 'Email' && c.tipo === 'email') items.set(c.valor, c.tipo)
        else if (defaultTab !== 'Email' && c.tipo !== 'email') items.set(c.valor, c.tipo)
      })

      if (items.size === 0) {
        if (defaultTab === 'Email' && contribuinte?.Email) {
          contribuinte.Email.split(/[,;/]/).forEach((e: string) => items.set(e.trim(), 'email'))
        } else if (defaultTab !== 'Email' && contribuinte?.Telefones) {
          contribuinte.Telefones.split(/[,;/]/).forEach((t: string) =>
            items.set(t.trim(), 'telefone_celular'),
          )
        }
      }

      const arr = Array.from(items.entries())
        .map(([valor, tipo]) => ({ valor, tipo }))
        .filter((x) => x.valor)

      setContatosDisponiveis(arr)
      setSelectedContatos(arr.map((a) => a.valor))

      let table = ''
      if (defaultTab === 'WhatsApp') table = 'whatsapp_templates'
      else if (defaultTab === 'Email') table = 'email_templates'
      else if (defaultTab === 'SMS') table = 'sms_templates'

      const { data: tpls } = await supabase.from(table as any).select('*')
      setTemplates(tpls || [])
    } catch (err) {
      toast.error('Erro ao carregar dados.')
    } finally {
      setLoading(false)
    }
  }

  const handleDisparar = async () => {
    if (selectedContatos.length === 0) {
      toast.error('Selecione ao menos um contato.')
      return
    }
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
      const { data: acao, error: acaoError } = await supabase
        .from('acoes_carteira')
        .insert({
          carteira_id: carteiraId,
          tipo_acao: defaultTab,
          status: isScheduled ? 'Agendada' : 'Em Andamento',
          data_agendada: isScheduled ? scheduledDate : null,
          template_id: selectedTemplate,
        } as any)
        .select()
        .single()

      if (acaoError || !acao) throw new Error('Erro ao registrar ação.')

      // Map IdGuia to IdParcela for acao_debitos
      const { data: debitos } = await supabase
        .from('Debitos')
        .select('IdParcela')
        .eq('IdGuia', debitoId)

      const parcelasIds = debitos ? debitos.map((d) => d.IdParcela) : []

      if (parcelasIds.length > 0) {
        const acaoDebitos = parcelasIds.map((id) => ({ acao_id: acao.id, debito_id: id }))
        await supabase.from('acao_debitos').insert(acaoDebitos)
      } else {
        await supabase.from('acao_debitos').insert({ acao_id: acao.id, debito_id: debitoId })
      }

      if (!isScheduled) {
        const { error: funcError } = await supabase.functions.invoke('typebot-webhook', {
          body: {
            actionId: acao.id,
            carteiraId,
            selectedIds: parcelasIds.length > 0 ? parcelasIds : [debitoId],
            tipoAcao: defaultTab,
            destinatario: [contribuinteCrc],
            contribuinteCrc,
            contatosSelecionados: selectedContatos,
            templateId: selectedTemplate,
            isManual: true,
            agrupamento: 'guia',
          },
        })
        if (funcError) throw funcError
      }

      toast.success(isScheduled ? 'Disparo agendado com sucesso!' : 'Disparo iniciado com sucesso!')
      setOpen(false)
      navigate(`/disparos?carteiraId=${carteiraId}`)
    } catch (err: any) {
      toast.error('Falha ao processar o disparo', { description: err.message })
    } finally {
      setSending(false)
    }
  }

  const handleSelectAll = (checked: boolean) => {
    setSelectedContatos(checked ? contatosDisponiveis.map((c) => c.valor) : [])
  }

  const toggleContato = (val: string, checked: boolean) => {
    setSelectedContatos((prev) => (checked ? [...prev, val] : prev.filter((c) => c !== val)))
  }

  const handleFilterChange = (filtro: string) => {
    const filterFn = (tipo: string) => {
      if (!tipo) return true
      if (filtro === 'todos') return true
      if (filtro === 'contribuinte')
        return ['telefone_celular', 'telefone_fixo', 'email'].includes(tipo)
      if (filtro === 'conjuge')
        return ['telefone_celular', 'telefone_fixo', 'email', 'celular_conjuge'].includes(tipo)
      if (filtro === 'socios')
        return ['telefone_celular', 'telefone_fixo', 'email', 'celular_socio'].includes(tipo)
      if (filtro === 'parentes')
        return [
          'telefone_celular',
          'telefone_fixo',
          'email',
          'celular_mae',
          'celular_pai',
          'celular_filho',
          'celular_irmao',
        ].includes(tipo)
      return true
    }

    const toSelect = contatosDisponiveis.filter((c) => filterFn(c.tipo)).map((c) => c.valor)
    setSelectedContatos(toSelect)
  }

  const icon =
    defaultTab === 'WhatsApp' ? (
      <MessageSquare className="w-4 h-4" />
    ) : defaultTab === 'Email' ? (
      <Mail className="w-4 h-4" />
    ) : (
      <Phone className="w-4 h-4" />
    )

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent className="sm:max-w-[450px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Configurar Envio - {defaultTab}</SheetTitle>
          <SheetDescription>
            Contribuinte: <span className="font-semibold text-slate-800">{contribuinteNome}</span>
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="flex justify-center p-8">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="py-6 space-y-6">
            <div className="bg-slate-50 border border-border p-3 rounded-lg">
              <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between mb-3 border-b border-border pb-2">
                <h4 className="text-sm font-semibold flex items-center gap-2 text-slate-700">
                  {icon} Contatos ({contatosDisponiveis.length})
                </h4>
                {contatosDisponiveis.length > 0 && (
                  <Select onValueChange={handleFilterChange}>
                    <SelectTrigger className="w-[140px] h-7 text-[10px]">
                      <SelectValue placeholder="Selecionar Perfil" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="todos">Todos</SelectItem>
                      <SelectItem value="contribuinte">Somente Contribuinte</SelectItem>
                      <SelectItem value="conjuge">Contribuinte + Cônjuge</SelectItem>
                      <SelectItem value="socios">Contribuinte + Sócios</SelectItem>
                      <SelectItem value="parentes">Contribuinte + Parentes</SelectItem>
                    </SelectContent>
                  </Select>
                )}
              </div>

              {contatosDisponiveis.length > 1 && (
                <div className="flex items-center space-x-2 mb-3">
                  <Checkbox
                    id="sel-all"
                    checked={selectedContatos.length === contatosDisponiveis.length}
                    onCheckedChange={(c) => handleSelectAll(!!c)}
                  />
                  <Label htmlFor="sel-all" className="text-xs cursor-pointer">
                    Selecionar Todos
                  </Label>
                </div>
              )}

              <div className="space-y-2 max-h-[180px] overflow-auto pr-2">
                {contatosDisponiveis.length === 0 ? (
                  <p className="text-xs text-muted-foreground italic">
                    Nenhum contato encontrado para {defaultTab}.
                  </p>
                ) : (
                  contatosDisponiveis.map((c) => (
                    <div
                      key={c.valor}
                      className="flex items-center space-x-3 bg-white p-2 rounded border border-border"
                    >
                      <Checkbox
                        id={`c-${c.valor}`}
                        checked={selectedContatos.includes(c.valor)}
                        onCheckedChange={(chk) => toggleContato(c.valor, !!chk)}
                      />
                      <div className="flex flex-col flex-1">
                        <Label htmlFor={`c-${c.valor}`} className="text-sm cursor-pointer truncate">
                          {c.valor}
                        </Label>
                        <span className="text-[10px] text-muted-foreground uppercase mt-0.5">
                          {c.tipo.replace('celular_', 'Celular ').replace('telefone_', '')}
                        </span>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="space-y-2">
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

            <div className="space-y-3 pt-4 border-t border-border">
              <Label>Momento do Envio</Label>
              <RadioGroup
                value={isScheduled ? 'agendar' : 'imediato'}
                onValueChange={(v) => setIsScheduled(v === 'agendar')}
                className="flex flex-col gap-2"
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="imediato" id="r-imediato" />
                  <Label htmlFor="r-imediato" className="cursor-pointer">
                    Enviar Imediatamente
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="agendar" id="r-agendar" />
                  <Label htmlFor="r-agendar" className="cursor-pointer">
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
        )}

        <SheetFooter>
          <div className="flex justify-end gap-2 w-full pt-4 border-t">
            <Button variant="outline" onClick={() => setOpen(false)} disabled={sending}>
              Cancelar
            </Button>
            <Button
              onClick={handleDisparar}
              disabled={sending || selectedContatos.length === 0 || !selectedTemplate}
            >
              {sending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              {isScheduled ? 'Agendar' : 'Confirmar Disparo'}
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
