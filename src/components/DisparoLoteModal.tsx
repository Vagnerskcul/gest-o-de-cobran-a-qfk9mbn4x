import { useState } from 'react'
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
import { Label } from '@/components/ui/label'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { supabase } from '@/lib/supabase/client'
import { Loader2, Send, MessageSquare, Mail, Layers } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'

interface DisparoLoteModalProps {
  carteiraId: string
  selectedIds: number[]
  onSuccess?: () => void
}

export function DisparoLoteModal({ carteiraId, selectedIds, onSuccess }: DisparoLoteModalProps) {
  const [open, setOpen] = useState(false)
  const [sending, setSending] = useState(false)
  const [tipoDisparo, setTipoDisparo] = useState<'WhatsApp' | 'Email'>('WhatsApp')
  const [destinatario, setDestinatario] = useState<'principal' | 'todos'>('principal')
  const navigate = useNavigate()

  const handleDisparar = async () => {
    if (selectedIds.length === 0) return

    setSending(true)
    try {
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

      const acaoDebitos = selectedIds.map((id) => ({ acao_id: acao.id, debito_id: id }))
      const { error: adError } = await supabase.from('acao_debitos').insert(acaoDebitos)
      if (adError) console.error(adError)

      const { error: funcError } = await supabase.functions.invoke('typebot-webhook', {
        body: {
          actionId: acao.id,
          carteiraId,
          selectedIds,
          tipoAcao: tipoDisparo,
          destinatario: destinatario,
        },
      })

      if (funcError) throw funcError

      toast.success(`Disparo em lote (${selectedIds.length} débitos) iniciado!`)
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
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button disabled={selectedIds.length === 0} className="gap-2 bg-primary">
          <Layers className="w-4 h-4" /> Disparo em Lote ({selectedIds.length})
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Disparo em Lote</DialogTitle>
          <DialogDescription>
            Você selecionou <span className="font-bold text-foreground">{selectedIds.length}</span>{' '}
            débitos para envio.
          </DialogDescription>
        </DialogHeader>

        <div className="py-4 space-y-6">
          <div className="space-y-3">
            <Label>Canal de Envio</Label>
            <Tabs defaultValue="WhatsApp" onValueChange={(v) => setTipoDisparo(v as any)}>
              <TabsList className="grid w-full grid-cols-2">
                <TabsTrigger value="WhatsApp" className="flex items-center gap-2">
                  <MessageSquare className="w-4 h-4" /> WhatsApp
                </TabsTrigger>
                <TabsTrigger value="Email" className="flex items-center gap-2">
                  <Mail className="w-4 h-4" /> E-mail
                </TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          <div className="space-y-3">
            <Label>Regra de Destinatários</Label>
            <RadioGroup defaultValue="principal" onValueChange={(v) => setDestinatario(v as any)}>
              <div className="flex items-center space-x-2 border p-3 rounded-md">
                <RadioGroupItem value="principal" id="r-principal" />
                <Label htmlFor="r-principal" className="flex flex-col cursor-pointer">
                  <span>Apenas Contato Principal</span>
                  <span className="text-xs text-muted-foreground font-normal">
                    Envia apenas para o contato marcado como principal do débito.
                  </span>
                </Label>
              </div>
              <div className="flex items-center space-x-2 border p-3 rounded-md">
                <RadioGroupItem value="todos" id="r-todos" />
                <Label htmlFor="r-todos" className="flex flex-col cursor-pointer">
                  <span>Todos os Contatos</span>
                  <span className="text-xs text-muted-foreground font-normal">
                    Envia para todos os contatos vinculados aos contribuintes do débito.
                  </span>
                </Label>
              </div>
            </RadioGroup>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => setOpen(false)} disabled={sending}>
            Cancelar
          </Button>
          <Button onClick={handleDisparar} disabled={sending}>
            {sending ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Send className="w-4 h-4 mr-2" />
            )}
            Confirmar Disparos
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
