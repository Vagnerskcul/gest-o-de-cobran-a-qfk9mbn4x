import { useState } from 'react'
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
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'

interface ActionDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedIds: number[]
  carteiraId: string
  onSuccess: () => void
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
  selectedIds,
  carteiraId,
  onSuccess,
}: ActionDialogProps) {
  const [tipoAcao, setTipoAcao] = useState('')
  const [dataAgendada, setDataAgendada] = useState('')
  const [saving, setSaving] = useState(false)
  const { toast } = useToast()

  const handleCreate = async () => {
    if (!tipoAcao) {
      return toast({
        title: 'Aviso',
        description: 'Selecione o tipo de ação.',
        variant: 'destructive',
      })
    }
    if (!dataAgendada) {
      return toast({
        title: 'Aviso',
        description: 'Selecione a data e hora para a ação.',
        variant: 'destructive',
      })
    }

    setSaving(true)
    try {
      // 1. Create Action
      const { data: action, error } = await supabase
        .from('acoes_carteira')
        .insert({
          carteira_id: carteiraId,
          tipo_acao: tipoAcao,
          data_agendada: new Date(dataAgendada).toISOString(),
        })
        .select()
        .single()

      if (error || !action) throw error

      // 2. Link Action to selected debts
      const links = selectedIds.map((id) => ({ acao_id: action.id, debito_id: id }))
      const { error: linksError } = await supabase.from('acao_debitos').insert(links)

      if (linksError) throw linksError

      toast({
        title: 'Ação Programada!',
        description: `Ação de ${tipoAcao} agendada para ${selectedIds.length} débito(s).`,
      })
      onSuccess()
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: 'Falha ao programar ação: ' + err.message,
        variant: 'destructive',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Programar Ação</DialogTitle>
          <DialogDescription>
            Você selecionou {selectedIds.length} débito(s) para esta ação.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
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
            <Label>Data e Hora do Disparo</Label>
            <Input
              type="datetime-local"
              value={dataAgendada}
              onChange={(e) => setDataAgendada(e.target.value)}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleCreate} disabled={saving}>
            {saving ? 'Salvando...' : 'Confirmar e Programar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
