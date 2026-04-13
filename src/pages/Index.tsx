import { useState, useEffect } from 'react'
import { Search, Plus, Filter } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export default function Index() {
  const [debitos, setDebitos] = useState<any[]>([])
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [isWalletDialogOpen, setIsWalletDialogOpen] = useState(false)
  const [searchTerm, setSearchTerm] = useState('')

  // Wallet Form
  const [walletName, setWalletName] = useState('')
  const [walletResponsible, setWalletResponsible] = useState('')
  const [walletStatus, setWalletStatus] = useState('Ativa')
  const [creatingWallet, setCreatingWallet] = useState(false)

  const { toast } = useToast()

  useEffect(() => {
    fetchDebitos()
  }, [])

  const fetchDebitos = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('Debitos_imoveis')
      .select(`
        IdGuia,
        ExercicioLancto,
        VlrTotalGuia,
        Tributos ( Abreviacao ),
        Fisicos ( Inscricao ),
        Contribuintes ( Nome, CgcCpf )
      `)
      .limit(100)

    if (error) {
      console.error(error)
      toast({ title: 'Erro', description: 'Erro ao carregar débitos', variant: 'destructive' })
    } else {
      setDebitos(data || [])
    }
    setLoading(false)
  }

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedIds(debitos.map((d) => d.IdGuia))
    } else {
      setSelectedIds([])
    }
  }

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedIds((prev) => [...prev, id])
    } else {
      setSelectedIds((prev) => prev.filter((i) => i !== id))
    }
  }

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)
  }

  const handleCreateWallet = async () => {
    if (!walletName) {
      toast({ title: 'Aviso', description: 'Informe o nome da carteira.', variant: 'destructive' })
      return
    }

    setCreatingWallet(true)
    const { data: wallet, error: walletError } = await supabase
      .from('carteiras')
      .insert({
        nome: walletName,
        responsavel: walletResponsible,
        status: walletStatus,
      })
      .select()
      .single()

    if (walletError || !wallet) {
      toast({ title: 'Erro', description: 'Erro ao criar carteira.', variant: 'destructive' })
      setCreatingWallet(false)
      return
    }

    const links = selectedIds.map((id) => ({
      carteira_id: wallet.id,
      debito_id: id,
    }))

    const { error: linksError } = await supabase.from('carteira_debitos').insert(links)

    if (linksError) {
      toast({ title: 'Erro', description: 'Erro ao vincular débitos.', variant: 'destructive' })
    } else {
      toast({ title: 'Sucesso', description: 'Carteira criada com sucesso!' })
      setIsWalletDialogOpen(false)
      setSelectedIds([])
      setWalletName('')
      setWalletResponsible('')
    }
    setCreatingWallet(false)
  }

  const filteredDebitos = debitos.filter((d) => {
    if (!searchTerm) return true
    const term = searchTerm.toLowerCase()
    return (
      d.Contribuintes?.Nome?.toLowerCase().includes(term) ||
      d.Contribuintes?.CgcCpf?.toLowerCase().includes(term) ||
      d.Fisicos?.Inscricao?.toLowerCase().includes(term)
    )
  })

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shrink-0 shadow-sm z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground">Consulta de Débitos</h2>
          <p className="text-muted-foreground mt-1">
            Busque débitos no repositório e crie novas carteiras de cobrança.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            className="bg-primary text-white"
            disabled={selectedIds.length === 0}
            onClick={() => setIsWalletDialogOpen(true)}
          >
            <Plus className="w-4 h-4 mr-2" />
            Criar Carteira ({selectedIds.length})
          </Button>
        </div>
      </div>

      <div className="flex-1 flex flex-col min-h-0 p-6 max-w-7xl mx-auto w-full">
        <div className="flex gap-2 mb-6">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome, CPF/CNPJ, inscrição..."
              className="pl-9 bg-white"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
          </div>
          <Button variant="outline" className="bg-white">
            <Filter className="w-4 h-4 mr-2" /> Filtros Avançados
          </Button>
        </div>

        <div className="flex-1 bg-white border border-border rounded-lg shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-auto flex-1">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={
                        selectedIds.length > 0 && selectedIds.length === filteredDebitos.length
                      }
                      onCheckedChange={handleSelectAll}
                    />
                  </TableHead>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Inscrição</TableHead>
                  <TableHead>Tributo</TableHead>
                  <TableHead>Exercício</TableHead>
                  <TableHead className="text-right">Valor Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      Carregando débitos...
                    </TableCell>
                  </TableRow>
                ) : filteredDebitos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center py-8 text-muted-foreground">
                      Nenhum débito encontrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredDebitos.map((debito) => (
                    <TableRow key={debito.IdGuia}>
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.includes(debito.IdGuia)}
                          onCheckedChange={(c) => handleSelectOne(debito.IdGuia, !!c)}
                        />
                      </TableCell>
                      <TableCell className="font-medium">
                        {debito.Contribuintes?.Nome || 'N/I'}
                      </TableCell>
                      <TableCell>{debito.Contribuintes?.CgcCpf || 'N/I'}</TableCell>
                      <TableCell>{debito.Fisicos?.Inscricao || 'N/I'}</TableCell>
                      <TableCell>{debito.Tributos?.Abreviacao || 'N/I'}</TableCell>
                      <TableCell>{debito.ExercicioLancto}</TableCell>
                      <TableCell className="text-right font-medium text-destructive">
                        {formatCurrency(debito.VlrTotalGuia)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      <Dialog open={isWalletDialogOpen} onOpenChange={setIsWalletDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Criar Nova Carteira</DialogTitle>
            <DialogDescription>
              Você está prestes a criar uma carteira com {selectedIds.length} débitos selecionados.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome da Carteira</Label>
              <Input
                placeholder="Ex: IPTU 2023 - Atraso Alto"
                value={walletName}
                onChange={(e) => setWalletName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Responsável</Label>
              <Input
                placeholder="Nome do operador"
                value={walletResponsible}
                onChange={(e) => setWalletResponsible(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>Status Inicial</Label>
              <Select value={walletStatus} onValueChange={setWalletStatus}>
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
            <Button variant="outline" onClick={() => setIsWalletDialogOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleCreateWallet} disabled={creatingWallet}>
              {creatingWallet ? 'Criando...' : 'Confirmar e Criar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
