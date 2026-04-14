import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Button } from '@/components/ui/button'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Checkbox } from '@/components/ui/checkbox'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'

interface ActionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedDebitos: any[]
  carteiraId: string
  onSuccess: () => void
  defaultAction?: string
}

const acoes = [
  'WhatsApp',
  'E-mail',
  'SMS',
  'Correios',
  'Ligação',
  'Negativação',
  'Protesto',
  'Enriquecimento de Dados',
  'Execução Fiscal',
]

export function ActionDialog({
  open,
  onOpenChange,
  selectedDebitos,
  carteiraId,
  onSuccess,
  defaultAction,
}: ActionDialogProps) {
  const [tipoAcao, setTipoAcao] = useState('')
  const [execucao, setExecucao] = useState('imediato')
  const [dataAgendada, setDataAgendada] = useState('')
  const [destinatarioBulk, setDestinatarioBulk] = useState('principal')
  const [selectedContribuintes, setSelectedContribuintes] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  const isSingle = selectedDebitos.length === 1
  const singleDebito = isSingle ? selectedDebitos[0] : null

  useEffect(() => {
    if (open) {
      setTipoAcao(defaultAction || '')
      setExecucao('imediato')
      setDataAgendada('')
      setDestinatarioBulk('principal')
      if (isSingle && singleDebito) {
        const princ = singleDebito.Principal?.Crc
        if (princ) setSelectedContribuintes([princ])
        else setSelectedContribuintes([])
      }
    }
  }, [open, defaultAction, isSingle, singleDebito])

  const handleCreate = async () => {
    if (!tipoAcao) {
      return toast({
        title: 'Aviso',
        description: 'Selecione o tipo de ação.',
        variant: 'destructive',
      })
    }
    if (execucao === 'agendado' && !dataAgendada) {
      return toast({
        title: 'Aviso',
        description: 'Selecione a data e hora.',
        variant: 'destructive',
      })
    }
    if (isSingle && selectedContribuintes.length === 0) {
      return toast({
        title: 'Aviso',
        description: 'Selecione ao menos um destinatário.',
        variant: 'destructive',
      })
    }

    setSaving(true)
    try {
      const { data: action, error } = await supabase
        .from('acoes_carteira')
        .insert({
          carteira_id: carteiraId,
          tipo_acao: tipoAcao,
          status: execucao === 'imediato' ? 'Processando' : 'Agendada',
          data_agendada:
            execucao === 'agendado'
              ? new Date(dataAgendada).toISOString()
              : new Date().toISOString(),
        })
        .select()
        .single()

      if (error || !action) throw error

      const links = selectedDebitos.map((d) => ({ acao_id: action.id, debito_id: d.IdGuia }))
      const { error: linksError } = await supabase.from('acao_debitos').insert(links)

      if (linksError) throw linksError

      if (execucao === 'imediato') {
        const { error: fnError } = await supabase.functions.invoke('typebot-webhook', {
          body: {
            actionId: action.id,
            carteiraId,
            selectedIds: selectedDebitos.map((d) => d.IdGuia),
            destinatario: isSingle ? selectedContribuintes : destinatarioBulk,
            tipoAcao,
          },
        })
        if (fnError) console.error('Edge function error:', fnError)
      }

      toast({
        title: 'Ação Registrada!',
        description:
          execucao === 'imediato'
            ? `Disparo de ${tipoAcao} iniciado para ${selectedDebitos.length} débito(s).`
            : `Ação de ${tipoAcao} agendada com sucesso.`,
      })
      onSuccess()
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: 'Falha ao registrar ação: ' + err.message,
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[425px]">
        <DialogHeader>
          <DialogTitle>Programar Ação</DialogTitle>
          <DialogDescription>{selectedDebitos.length} débito(s) selecionado(s).</DialogDescription>
        </DialogHeader>
        <div className="space-y-5 py-4">
          <div className="space-y-2">
            <Label>Tipo de Ação</Label>
            <Select value={tipoAcao} onValueChange={setTipoAcao}>
              <SelectTrigger>
                <SelectValue placeholder="Selecione uma ação..." />
              </SelectTrigger>
              <SelectContent>
                {acoes.map((a) => (
                  <SelectItem key={a} value={a}>
                    {a}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label>Execução</Label>
            <RadioGroup value={execucao} onValueChange={setExecucao} className="flex gap-4">
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="imediato" id="r1" />
                <Label htmlFor="r1" className="cursor-pointer">
                  Imediato
                </Label>
              </div>
              <div className="flex items-center space-x-2">
                <RadioGroupItem value="agendado" id="r2" />
                <Label htmlFor="r2" className="cursor-pointer">
                  Agendar
                </Label>
              </div>
            </RadioGroup>
          </div>

          {execucao === 'agendado' && (
            <div className="space-y-2 animate-in fade-in zoom-in duration-200">
              <Label>Data e Hora do Disparo</Label>
              <Input
                type="datetime-local"
                value={dataAgendada}
                onChange={(e) => setDataAgendada(e.target.value)}
              />
            </div>
          )}

          {isSingle && singleDebito ? (
            <div className="space-y-2">
              <Label>Destinatários (Vinculados)</Label>
              <div className="space-y-2 border rounded-md p-3 max-h-40 overflow-y-auto bg-slate-50">
                {singleDebito.Contribuintes.map((c: any) => (
                  <div key={c.Crc} className="flex items-center space-x-2">
                    <Checkbox
                      id={`c-${c.Crc}`}
                      checked={selectedContribuintes.includes(c.Crc)}
                      onCheckedChange={(checked) => {
                        if (checked) setSelectedContribuintes((prev) => [...prev, c.Crc])
                        else setSelectedContribuintes((prev) => prev.filter((id) => id !== c.Crc))
                      }}
                    />
                    <Label htmlFor={`c-${c.Crc}`} className="text-sm font-normal cursor-pointer">
                      {c.Nome}{' '}
                      {c.EhPrincipal === 'SIM' ? (
                        <span className="text-emerald-600 font-medium">(Principal)</span>
                      ) : (
                        ''
                      )}
                    </Label>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2">
              <Label>Destinatários</Label>
              <Select value={destinatarioBulk} onValueChange={setDestinatarioBulk}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="principal">Apenas Contribuinte Principal</SelectItem>
                  <SelectItem value="todos">Todos os Contribuintes Vinculados</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleCreate} disabled={saving}>
            {saving
              ? 'Processando...'
              : execucao === 'imediato'
                ? 'Disparar Agora'
                : 'Confirmar Agendamento'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
