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
  const [tipoDisparo, setTipoDisparo] = useState<'WhatsApp' | 'Email' | 'SMS'>('WhatsApp')
  const [destinatario, setDestinatario] = useState<
    'principal' | 'todos_ativos' | 'todos_com_saida'
  >('principal')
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
      <DialogContent className="sm:max-w-[500px]">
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
            <Label>Regra de Destinatários</Label>
            <RadioGroup defaultValue="principal" onValueChange={(v) => setDestinatario(v as any)}>
              <div className="flex flex-col gap-2">
                <div className="flex items-start space-x-3 border p-3 rounded-md bg-white">
                  <RadioGroupItem value="principal" id="r-principal" className="mt-1" />
                  <Label htmlFor="r-principal" className="flex flex-col cursor-pointer">
                    <span className="font-medium text-slate-800">Apenas Contato Principal</span>
                    <span className="text-xs text-muted-foreground font-normal mt-0.5">
                      Envia apenas para o titular atual principal do débito (ou titular recente do
                      mesmo exercício).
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
                      Envia para todos os contatos ativos vinculados (sem data de saída registrada).
                    </span>
                  </Label>
                </div>
                <div className="flex items-start space-x-3 border p-3 rounded-md bg-white">
                  <RadioGroupItem value="todos_com_saida" id="r-todos-com-saida" className="mt-1" />
                  <Label htmlFor="r-todos-com-saida" className="flex flex-col cursor-pointer">
                    <span className="font-medium text-slate-800">Ativos + Saídas no Exercício</span>
                    <span className="text-xs text-muted-foreground font-normal mt-0.5">
                      Envia para os ativos e também para aqueles que saíram após o lançamento do
                      tributo (ex: a partir de 01/01 do ano do débito).
                    </span>
                  </Label>
                </div>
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
