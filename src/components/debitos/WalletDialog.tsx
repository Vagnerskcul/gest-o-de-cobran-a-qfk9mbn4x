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

interface WalletDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedIds: number[]
  onSuccess: () => void
}

export function WalletDialog({ open, onOpenChange, selectedIds, onSuccess }: WalletDialogProps) {
  const [name, setName] = useState('')
  const [responsible, setResponsible] = useState('')
  const [status, setStatus] = useState('Ativa')
  const [creating, setCreating] = useState(false)
  const { toast } = useToast()

  const handleCreate = async () => {
    if (!name)
      return toast({ title: 'Aviso', description: 'Informe o nome.', variant: 'destructive' })
    setCreating(true)
    const { data: wallet, error } = await supabase
      .from('carteiras')
      .insert({ nome: name, responsavel: responsible, status })
      .select()
      .single()
    if (error || !wallet) {
      toast({ title: 'Erro', description: 'Erro ao criar carteira.', variant: 'destructive' })
      setCreating(false)
      return
    }
    const links = selectedIds.map((id) => ({ carteira_id: wallet.id, debito_id: id }))
    await supabase.from('carteira_debitos').insert(links)
    toast({ title: 'Sucesso', description: 'Carteira criada!' })
    onSuccess()
    setCreating(false)
    setName('')
    setResponsible('')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Nova Carteira</DialogTitle>
          <DialogDescription>
            Você está prestes a criar uma carteira com {selectedIds.length} débitos.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <Label>Nome</Label>
            <Input
              placeholder="Ex: IPTU 2023 - Atraso Alto"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Responsável</Label>
            <Input
              placeholder="Nome do operador"
              value={responsible}
              onChange={(e) => setResponsible(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label>Status Inicial</Label>
            <Select value={status} onValueChange={setStatus}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="Ativa">Ativa</SelectItem>
                <SelectItem value="Em Espera">Em Espera</SelectItem>
                <SelectItem value="Pausada">Pausada</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleCreate} disabled={creating}>
            {creating ? 'Criando...' : 'Confirmar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
