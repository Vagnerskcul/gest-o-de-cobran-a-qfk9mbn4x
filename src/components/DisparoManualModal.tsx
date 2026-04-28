import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogTrigger,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Label } from '@/components/ui/label'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { supabase } from '@/lib/supabase/client'
import { Loader2, Send, Phone, Mail, MessageSquare } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'

interface DisparoManualModalProps {
  debitoId: number
  carteiraId: string
  contribuinteCrc: number
  contribuinteNome: string
  trigger?: React.ReactNode
  defaultTab?: 'WhatsApp' | 'Email' | 'SMS'
}

export function DisparoManualModal({
  debitoId,
  carteiraId,
  contribuinteCrc,
  contribuinteNome,
  trigger,
  defaultTab = 'WhatsApp',
}: DisparoManualModalProps) {
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [sending, setSending] = useState(false)
  const [tipoDisparo, setTipoDisparo] = useState<'WhatsApp' | 'Email' | 'SMS'>(defaultTab)
  const [telefones, setTelefones] = useState<string[]>([])
  const [emails, setEmails] = useState<string[]>([])
  const [selectedContatos, setSelectedContatos] = useState<string[]>([])
  const navigate = useNavigate()

  useEffect(() => {
    if (open) {
      loadContatos()
      setTipoDisparo(defaultTab)
    } else {
      setSelectedContatos([])
    }
  }, [open, contribuinteCrc, defaultTab])

  const loadContatos = async () => {
    setLoading(true)
    try {
      // Fetch from Contribuintes fallback
      const { data: contribuinte } = await supabase
        .from('Contribuintes')
        .select('Telefones, Email')
        .eq('CRC', contribuinteCrc)
        .single()

      // Fetch from enriched Contatos
      const { data: contatos } = await supabase
        .from('contatos')
        .select('*')
        .eq('contribuinte_crc', contribuinteCrc)

      const tels = new Set<string>()
      const ems = new Set<string>()

      // Add enriched contacts
      contatos?.forEach((c) => {
        if (c.tipo === 'email') ems.add(c.valor)
        else tels.add(c.valor)
      })

      // Fallback logic
      if (tels.size === 0 && contribuinte?.Telefones) {
        contribuinte.Telefones.split(/[,;/]/).forEach((t: string) => {
          const val = t.trim()
          if (val) tels.add(val)
        })
      }
      if (ems.size === 0 && contribuinte?.Email) {
        contribuinte.Email.split(/[,;/]/).forEach((e: string) => {
          const val = e.trim()
          if (val) ems.add(val)
        })
      }

      setTelefones(Array.from(tels))
      setEmails(Array.from(ems))
    } catch (err) {
      console.error('Error fetching contacts:', err)
      toast.error('Erro ao carregar contatos.')
    } finally {
      setLoading(false)
    }
  }

  const handleSelectContato = (val: string, checked: boolean) => {
    if (checked) {
      setSelectedContatos((prev) => [...prev, val])
    } else {
      setSelectedContatos((prev) => prev.filter((c) => c !== val))
    }
  }

  const handleSelectAll = (list: string[], checked: boolean) => {
    if (checked) {
      const newSelected = new Set([...selectedContatos, ...list])
      setSelectedContatos(Array.from(newSelected))
    } else {
      setSelectedContatos((prev) => prev.filter((c) => !list.includes(c)))
    }
  }

  const handleDisparar = async () => {
    if (selectedContatos.length === 0) {
      toast.error('Selecione ao menos um contato para o disparo.')
      return
    }

    setSending(true)
    try {
      // 1. Create Action
      const { data: acao, error: acaoError } = await supabase
        .from('acoes_carteira')
        .insert({
          carteira_id: carteiraId,
          tipo_acao: tipoDisparo,
          status: 'Em Andamento',
        })
        .select()
        .single()

      if (acaoError || !acao) throw new Error('Erro ao registrar ação.')

      // 2. Link Debit
      await supabase.from('acao_debitos').insert({
        acao_id: acao.id,
        debito_id: debitoId,
      })

      // 3. Call Webhook Background Process
      const { error: funcError } = await supabase.functions.invoke('typebot-webhook', {
        body: {
          actionId: acao.id,
          carteiraId,
          selectedIds: [debitoId],
          tipoAcao: tipoDisparo,
          destinatario: [contribuinteCrc],
          contatosSelecionados: selectedContatos,
        },
      })

      if (funcError) throw funcError

      toast.success('Disparo iniciado com sucesso!')
      setOpen(false)
      navigate(`/disparos?carteiraId=${carteiraId}`)
    } catch (err: any) {
      toast.error('Falha ao processar o disparo', { description: err.message })
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ? (
          trigger
        ) : (
          <Button variant="outline" size="sm" className="bg-white hover:bg-slate-50 h-8">
            <Send className="w-3.5 h-3.5 mr-2 text-primary" /> Disparo Manual
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Disparo Manual de Mensagem</DialogTitle>
          <DialogDescription>
            Contribuinte: <span className="font-semibold text-slate-800">{contribuinteNome}</span>
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center p-8">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="py-4">
            <Tabs defaultValue="WhatsApp" onValueChange={(v) => setTipoDisparo(v as any)}>
              <TabsList className="grid w-full grid-cols-3 mb-4">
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

              <TabsContent value="WhatsApp" className="space-y-4">
                <div className="bg-slate-50 border border-border p-4 rounded-lg">
                  <div className="flex items-center justify-between mb-3 border-b border-border pb-2">
                    <h4 className="text-sm font-semibold flex items-center gap-2 text-slate-700">
                      <Phone className="w-4 h-4" /> Telefones Encontrados
                    </h4>
                    {telefones.length > 0 && (
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="select-all-tel"
                          checked={telefones.every((t) => selectedContatos.includes(t))}
                          onCheckedChange={(c) => handleSelectAll(telefones, !!c)}
                        />
                        <Label htmlFor="select-all-tel" className="text-xs cursor-pointer">
                          Todos
                        </Label>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2.5 max-h-[200px] overflow-auto pr-2">
                    {telefones.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">
                        Nenhum telefone registrado ou enriquecido para este contribuinte.
                      </p>
                    ) : (
                      telefones.map((tel) => (
                        <div
                          key={tel}
                          className="flex items-center space-x-3 bg-white p-2 rounded border border-border"
                        >
                          <Checkbox
                            id={`tel-${tel}`}
                            checked={selectedContatos.includes(tel)}
                            onCheckedChange={(c) => handleSelectContato(tel, !!c)}
                          />
                          <Label
                            htmlFor={`tel-${tel}`}
                            className="text-sm cursor-pointer font-mono"
                          >
                            {tel}
                          </Label>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="Email" className="space-y-4">
                <div className="bg-slate-50 border border-border p-4 rounded-lg">
                  <div className="flex items-center justify-between mb-3 border-b border-border pb-2">
                    <h4 className="text-sm font-semibold flex items-center gap-2 text-slate-700">
                      <Mail className="w-4 h-4" /> E-mails Encontrados
                    </h4>
                    {emails.length > 0 && (
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="select-all-email"
                          checked={emails.every((e) => selectedContatos.includes(e))}
                          onCheckedChange={(c) => handleSelectAll(emails, !!c)}
                        />
                        <Label htmlFor="select-all-email" className="text-xs cursor-pointer">
                          Todos
                        </Label>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2.5 max-h-[200px] overflow-auto pr-2">
                    {emails.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">
                        Nenhum e-mail registrado ou enriquecido para este contribuinte.
                      </p>
                    ) : (
                      emails.map((em) => (
                        <div
                          key={em}
                          className="flex items-center space-x-3 bg-white p-2 rounded border border-border"
                        >
                          <Checkbox
                            id={`em-${em}`}
                            checked={selectedContatos.includes(em)}
                            onCheckedChange={(c) => handleSelectContato(em, !!c)}
                          />
                          <Label htmlFor={`em-${em}`} className="text-sm cursor-pointer truncate">
                            {em}
                          </Label>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </TabsContent>

              <TabsContent value="SMS" className="space-y-4">
                <div className="bg-slate-50 border border-border p-4 rounded-lg">
                  <div className="flex items-center justify-between mb-3 border-b border-border pb-2">
                    <h4 className="text-sm font-semibold flex items-center gap-2 text-slate-700">
                      <Phone className="w-4 h-4" /> Telefones para SMS
                    </h4>
                    {telefones.length > 0 && (
                      <div className="flex items-center space-x-2">
                        <Checkbox
                          id="select-all-sms"
                          checked={telefones.every((t) => selectedContatos.includes(t))}
                          onCheckedChange={(c) => handleSelectAll(telefones, !!c)}
                        />
                        <Label htmlFor="select-all-sms" className="text-xs cursor-pointer">
                          Todos
                        </Label>
                      </div>
                    )}
                  </div>
                  <div className="space-y-2.5 max-h-[200px] overflow-auto pr-2">
                    {telefones.length === 0 ? (
                      <p className="text-xs text-muted-foreground italic">
                        Nenhum telefone registrado para SMS.
                      </p>
                    ) : (
                      telefones.map((tel) => (
                        <div
                          key={`sms-${tel}`}
                          className="flex items-center space-x-3 bg-white p-2 rounded border border-border"
                        >
                          <Checkbox
                            id={`sms-${tel}`}
                            checked={selectedContatos.includes(tel)}
                            onCheckedChange={(c) => handleSelectContato(tel, !!c)}
                          />
                          <Label
                            htmlFor={`sms-${tel}`}
                            className="text-sm cursor-pointer font-mono"
                          >
                            {tel}
                          </Label>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              </TabsContent>
            </Tabs>
          </div>
        )}

        <DialogFooter className="border-t border-border pt-4">
          <Button variant="outline" onClick={() => setOpen(false)} disabled={sending}>
            Cancelar
          </Button>
          <Button onClick={handleDisparar} disabled={sending || selectedContatos.length === 0}>
            {sending ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Send className="w-4 h-4 mr-2" />
            )}
            Confirmar Disparo
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
