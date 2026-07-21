import { useState, useEffect } from 'react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { supabase } from '@/lib/supabase/client'
import { Loader2, Send, MessageSquare, Mail } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'
import { triggerParcelamentoCobranca } from '@/services/parcelamentos'

interface ParcelamentoCobrancaModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  parcelaIds: number[]
  carteiraId: string
  contribuinteNome: string
}

export function ParcelamentoCobrancaModal({
  open,
  onOpenChange,
  parcelaIds,
  carteiraId,
  contribuinteNome,
}: ParcelamentoCobrancaModalProps) {
  const [sending, setSending] = useState(false)
  const [channel, setChannel] = useState<'WhatsApp' | 'Email' | 'SMS'>('WhatsApp')
  const [templates, setTemplates] = useState<any[]>([])
  const [selectedTemplate, setSelectedTemplate] = useState<string>('')
  const navigate = useNavigate()

  useEffect(() => {
    if (open) {
      loadTemplates()
    } else {
      setSelectedTemplate('')
    }
  }, [open, channel])

  const loadTemplates = async () => {
    const table =
      channel === 'WhatsApp'
        ? 'whatsapp_templates'
        : channel === 'Email'
          ? 'email_templates'
          : 'sms_templates'
    const { data } = await supabase.from(table as any).select('*')
    setTemplates(data || [])
    setSelectedTemplate('')
  }

  const handleDisparar = async () => {
    if (!selectedTemplate) {
      toast.error('Selecione um modelo de mensagem.')
      return
    }
    setSending(true)
    try {
      await triggerParcelamentoCobranca(parcelaIds, carteiraId, channel, selectedTemplate)
      toast.success(`Disparo de ${channel} iniciado para ${parcelaIds.length} parcela(s)!`)
      onOpenChange(false)
      navigate(`/disparos?carteiraId=${carteiraId}`)
    } catch (err: any) {
      toast.error('Falha ao processar disparo', { description: err.message })
    } finally {
      setSending(false)
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="sm:max-w-[450px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Cobrança de Parcelamento</SheetTitle>
          <SheetDescription>
            Contribuinte: <span className="font-semibold text-slate-800">{contribuinteNome}</span>
            <br />
            {parcelaIds.length} parcela(s) selecionada(s)
          </SheetDescription>
        </SheetHeader>

        <div className="py-6 space-y-6">
          <div className="space-y-3">
            <Label>Canal de Envio</Label>
            <Tabs value={channel} onValueChange={(v) => setChannel(v as any)}>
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

          <div className="space-y-3">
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
        </div>

        <SheetFooter>
          <div className="flex justify-end gap-2 w-full pt-4 border-t">
            <Button variant="outline" onClick={() => onOpenChange(false)} disabled={sending}>
              Cancelar
            </Button>
            <Button onClick={handleDisparar} disabled={sending || !selectedTemplate}>
              {sending ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Send className="w-4 h-4 mr-2" />
              )}
              Confirmar Disparo
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
