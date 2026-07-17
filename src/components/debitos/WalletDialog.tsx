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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'
import { fetchParcelasByGroups, fetchParcelasByFilters } from '@/services/debitos-agrupados'
import { FiltersState } from '@/components/debitos/AdvancedFiltersSheet'

interface WalletDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedGroups: string[]
  onSuccess: () => void
  filters?: FiltersState
  searchTerm?: string
  isSelectAll?: boolean
  totalCount?: number
}

export function WalletDialog({
  open,
  onOpenChange,
  selectedGroups,
  onSuccess,
  filters,
  searchTerm,
  isSelectAll,
  totalCount,
}: WalletDialogProps) {
  const [mode, setMode] = useState<'new' | 'existing'>('new')
  const [name, setName] = useState('')
  const [responsible, setResponsible] = useState('')
  const [status, setStatus] = useState('Ativa')
  const [existingWalletId, setExistingWalletId] = useState('')
  const [wallets, setWallets] = useState<any[]>([])
  const [operadores, setOperadores] = useState<any[]>([])
  const [loading, setLoading] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    if (open) {
      supabase
        .from('carteiras')
        .select('id, nome')
        .neq('status', 'Excluída')
        .order('nome')
        .then(({ data }) => setWallets(data || []))
      supabase
        .from('perfis')
        .select('id, nome')
        .eq('role', 'Operador')
        .order('nome')
        .then(({ data }) => setOperadores(data || []))
    }
  }, [open])

  const handleConfirm = async () => {
    setLoading(true)

    let parcelas: number[]
    try {
      if (isSelectAll && filters) {
        parcelas = await fetchParcelasByFilters(searchTerm || '', filters)
      } else {
        parcelas = await fetchParcelasByGroups(selectedGroups)
      }
    } catch {
      toast({ title: 'Erro', description: 'Erro ao buscar parcelas.', variant: 'destructive' })
      setLoading(false)
      return
    }

    if (parcelas.length === 0) {
      toast({
        title: 'Aviso',
        description: 'Nenhuma parcela disponível para as guias selecionadas.',
        variant: 'destructive',
      })
      setLoading(false)
      return
    }

    if (mode === 'new') {
      if (!name) {
        setLoading(false)
        return toast({ title: 'Aviso', description: 'Informe o nome.', variant: 'destructive' })
      }

      const finalResponsible = responsible === 'none' ? null : responsible
      const { data: wallet, error } = await supabase
        .from('carteiras')
        .insert({ nome: name, responsavel: finalResponsible, status })
        .select()
        .single()

      if (error || !wallet) {
        toast({ title: 'Erro', description: 'Erro ao criar carteira.', variant: 'destructive' })
        setLoading(false)
        return
      }

      const links = parcelas.map((id) => ({ carteira_id: wallet.id, debito_id: id }))
      const BATCH_SIZE = 5000
      for (let i = 0; i < links.length; i += BATCH_SIZE) {
        const batch = links.slice(i, i + BATCH_SIZE)
        await supabase.from('carteira_debitos').insert(batch)
      }

      toast({
        title: 'Sucesso',
        description: `${parcelas.length} parcelas adicionadas à nova carteira!`,
      })
    } else {
      if (!existingWalletId) {
        setLoading(false)
        return toast({
          title: 'Aviso',
          description: 'Selecione uma carteira.',
          variant: 'destructive',
        })
      }

      const links = parcelas.map((id) => ({ carteira_id: existingWalletId, debito_id: id }))
      const BATCH_SIZE = 5000
      for (let i = 0; i < links.length; i += BATCH_SIZE) {
        const batch = links.slice(i, i + BATCH_SIZE)
        const { error } = await supabase
          .from('carteira_debitos')
          .upsert(batch, { onConflict: 'carteira_id,debito_id' })

        if (error) {
          toast({
            title: 'Erro',
            description: 'Erro ao adicionar débitos.',
            variant: 'destructive',
          })
          setLoading(false)
          return
        }
      }
      toast({
        title: 'Sucesso',
        description: `${parcelas.length} parcelas adicionadas à carteira!`,
      })
    }

    onSuccess()
    setLoading(false)
    setName('')
    setResponsible('')
    onOpenChange(false)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Gerenciar Carteira</DialogTitle>
          <DialogDescription>
            {isSelectAll ? (
              <>
                Você selecionou todos os {totalCount || '...'} grupos filtrados. As parcelas
                disponíveis serão associadas à carteira.
              </>
            ) : (
              <>
                Você selecionou {selectedGroups.length} guia(s). As parcelas disponíveis (
                {selectedGroups.length > 0 ? 'buscando...' : '0'}) serão associadas à carteira.
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <Tabs value={mode} onValueChange={(v: any) => setMode(v)} className="mt-4">
          <TabsList className="grid w-full grid-cols-2 mb-4">
            <TabsTrigger value="new">Nova Carteira</TabsTrigger>
            <TabsTrigger value="existing">Adicionar à Existente</TabsTrigger>
          </TabsList>

          <TabsContent value="new" className="space-y-4">
            <div className="space-y-2">
              <Label>Nome da Carteira</Label>
              <Input
                placeholder="Ex: IPTU 2023 - Atraso Alto"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Responsável (Operador)</Label>
              <Select value={responsible || 'none'} onValueChange={setResponsible}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um operador..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Não atribuído</SelectItem>
                  {operadores.map((op) => (
                    <SelectItem key={op.id} value={op.nome}>
                      {op.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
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
          </TabsContent>

          <TabsContent value="existing" className="space-y-4">
            <div className="space-y-2 pt-2 pb-6">
              <Label>Selecione a Carteira Ativa</Label>
              <Select value={existingWalletId} onValueChange={setExistingWalletId}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione..." />
                </SelectTrigger>
                <SelectContent>
                  {wallets.length === 0 ? (
                    <SelectItem value="none" disabled>
                      Nenhuma carteira ativa
                    </SelectItem>
                  ) : (
                    wallets.map((w) => (
                      <SelectItem key={w.id} value={w.id}>
                        {w.nome}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleConfirm} disabled={loading}>
            {loading ? 'Salvando...' : 'Confirmar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
