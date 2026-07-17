import { useState, useEffect } from 'react'
import { Loader2 } from 'lucide-react'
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
import { Progress } from '@/components/ui/progress'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'
import { fetchParcelasByGroups, fetchParcelasByFilters } from '@/services/debitos-agrupados'
import { FiltersState } from '@/components/debitos/AdvancedFiltersSheet'

const RPC_BATCH_SIZE = 50
const BATCH_DELAY_MS = 200

interface BulkResult {
  inserted: number
  already_linked: number
}

async function bulkAssociate(
  walletId: string,
  debitoIds: number[],
  onProgress: (label: string, percent: number) => void,
): Promise<BulkResult> {
  let totalInserted = 0
  let totalAlreadyLinked = 0
  const totalChunks = Math.ceil(debitoIds.length / RPC_BATCH_SIZE)

  for (let i = 0; i < debitoIds.length; i += RPC_BATCH_SIZE) {
    const batch = debitoIds.slice(i, i + RPC_BATCH_SIZE)
    const chunkNum = Math.floor(i / RPC_BATCH_SIZE) + 1

    onProgress(
      `Processando lote ${chunkNum} de ${totalChunks}...`,
      Math.round((chunkNum / totalChunks) * 100),
    )

    const { data, error } = await supabase.rpc('bulk_associate_debitos', {
      p_carteira_id: walletId,
      p_debito_ids: batch,
    })

    if (error) {
      throw new Error(
        `Erro no lote ${chunkNum}/${totalChunks}: ${error.message} (código: ${error.code || 'N/A'})`,
      )
    }

    const result = data as BulkResult
    totalInserted += result?.inserted ?? 0
    totalAlreadyLinked += result?.already_linked ?? 0

    if (i + RPC_BATCH_SIZE < debitoIds.length) {
      await new Promise((resolve) => setTimeout(resolve, BATCH_DELAY_MS))
    }
  }

  return { inserted: totalInserted, already_linked: totalAlreadyLinked }
}

function resetState(
  setLoading: (v: boolean) => void,
  setProgress: (v: number) => void,
  setProgressLabel: (v: string) => void,
) {
  setLoading(false)
  setProgress(0)
  setProgressLabel('')
}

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
  const [progress, setProgress] = useState(0)
  const [progressLabel, setProgressLabel] = useState('')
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
    setProgress(0)
    setProgressLabel('Buscando parcelas...')

    let parcelas: number[]
    try {
      if (isSelectAll && filters) {
        parcelas = await fetchParcelasByFilters(searchTerm || '', filters)
      } else {
        parcelas = await fetchParcelasByGroups(selectedGroups)
      }
    } catch {
      toast({ title: 'Erro', description: 'Erro ao buscar parcelas.', variant: 'destructive' })
      resetState(setLoading, setProgress, setProgressLabel)
      return
    }

    if (parcelas.length === 0) {
      toast({
        title: 'Aviso',
        description: 'Nenhuma parcela disponível para as guias selecionadas.',
        variant: 'destructive',
      })
      resetState(setLoading, setProgress, setProgressLabel)
      return
    }

    if (mode === 'new') {
      if (!name) {
        resetState(setLoading, setProgress, setProgressLabel)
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
        resetState(setLoading, setProgress, setProgressLabel)
        return
      }

      try {
        const result = await bulkAssociate(wallet.id, parcelas, setProgressLabel)
        toast({
          title: 'Sucesso',
          description: `${result.inserted} parcelas adicionadas à nova carteira!${
            result.already_linked > 0 ? ` (${result.already_linked} já estavam associadas)` : ''
          }`,
        })
      } catch (err: any) {
        toast({
          title: 'Erro ao Associar Parcelas',
          description: err?.message || 'Erro desconhecido durante a associação.',
          variant: 'destructive',
        })
        resetState(setLoading, setProgress, setProgressLabel)
        return
      }
    } else {
      if (!existingWalletId) {
        resetState(setLoading, setProgress, setProgressLabel)
        return toast({
          title: 'Aviso',
          description: 'Selecione uma carteira.',
          variant: 'destructive',
        })
      }

      try {
        const result = await bulkAssociate(existingWalletId, parcelas, setProgressLabel)
        toast({
          title: 'Sucesso',
          description: `${result.inserted} parcelas adicionadas à carteira!${
            result.already_linked > 0 ? ` (${result.already_linked} já estavam associadas)` : ''
          }`,
        })
      } catch (err: any) {
        toast({
          title: 'Erro ao Associar Parcelas',
          description: err?.message || 'Erro desconhecido durante a associação.',
          variant: 'destructive',
        })
        resetState(setLoading, setProgress, setProgressLabel)
        return
      }
    }

    onSuccess()
    resetState(setLoading, setProgress, setProgressLabel)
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

        {loading && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-sm text-muted-foreground">
              <span>{progressLabel || 'Processando...'}</span>
              {progress > 0 && <span>{progress}%</span>}
            </div>
            {progress > 0 && <Progress value={progress} className="h-2" />}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={loading}>
            Cancelar
          </Button>
          <Button onClick={handleConfirm} disabled={loading}>
            {loading ? (
              <>
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                Processando...
              </>
            ) : (
              'Confirmar'
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
