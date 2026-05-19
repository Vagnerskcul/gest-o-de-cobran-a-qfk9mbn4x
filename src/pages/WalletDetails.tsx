import { useEffect, useState, useCallback, useMemo } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, Loader2, Send, Edit, Trash2, SlidersHorizontal } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetTrigger,
} from '@/components/ui/sheet'
import { DisparoLoteModal } from '@/components/DisparoLoteModal'
import { DebitDetailsSheet } from '@/components/DebitDetailsSheet'
import { Eye } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { toast } from 'sonner'

export default function WalletDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()

  const [carteira, setCarteira] = useState<any>(null)
  const [debitos, setDebitos] = useState<any[]>([])
  const [selectedDebitos, setSelectedDebitos] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDebitId, setSelectedDebitId] = useState<number | null>(null)

  // Filters State
  const [walletFiltersOpen, setWalletFiltersOpen] = useState(false)
  const [filters, setFilters] = useState({
    idGuia: '',
    idGuiaExclude: false,
    inscricao: '',
    inscricaoExclude: false,
    contribuinte: '',
    contribuinteExclude: false,
    cpfCnpj: '',
    cpfCnpjExclude: false,
    valorMin: '',
    valorMax: '',
  })

  // Edit / Delete State
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [editData, setEditData] = useState({ nome: '', responsavel: '', status: '' })
  const [processing, setProcessing] = useState(false)

  const loadData = useCallback(async () => {
    if (!id) return
    setLoading(true)

    const { data: cartData } = await supabase.from('carteiras').select('*').eq('id', id).single()
    setCarteira(cartData)
    if (cartData) {
      setEditData({
        nome: cartData.nome,
        responsavel: cartData.responsavel || '',
        status: cartData.status,
      })
    }

    const { data: cartDebitos } = await supabase
      .from('carteira_debitos')
      .select(`
        debito_id,
        Debitos (
          IdGuia,
          ExercicioLancto,
          VlrTotalGuia,
          VlrOriginal,
          VlrCorrecao,
          VlrJuros,
          VlrMulta,
          VlrHonorarios,
          Fisicos (
            Inscricao,
            Fisico_outros (
              EhPrincipal,
              DtSaida,
              Contribuintes (
                CRC,
                Nome,
                CgcCpf
              )
            )
          )
        )
      `)
      .eq('carteira_id', id)

    if (cartDebitos) {
      const mapped = cartDebitos.map((item: any) => {
        const debito = item.Debitos
        const fisico = Array.isArray(debito?.Fisicos) ? debito?.Fisicos[0] : debito?.Fisicos
        const fisicoOutros = Array.isArray(fisico?.Fisico_outros)
          ? fisico?.Fisico_outros
          : fisico?.Fisico_outros
            ? [fisico?.Fisico_outros]
            : []

        const exercicio = debito?.ExercicioLancto
        const isPrincipalFlag = (val: any) =>
          val && ['S', 'SIM'].includes(String(val).toUpperCase().trim())

        let principal = fisicoOutros.find(
          (fo: any) => isPrincipalFlag(fo.EhPrincipal) && !fo.DtSaida,
        )
        if (!principal) principal = fisicoOutros.find((fo: any) => !fo.DtSaida)
        if (!principal && exercicio) {
          principal = fisicoOutros.find((fo: any) => {
            if (fo.DtSaida && isPrincipalFlag(fo.EhPrincipal)) {
              return new Date(fo.DtSaida).getFullYear() >= exercicio
            }
            return false
          })
        }
        principal = principal || fisicoOutros[0]

        const contribuinte = Array.isArray(principal?.Contribuintes)
          ? principal?.Contribuintes[0]
          : principal?.Contribuintes

        return {
          debito_id: debito?.IdGuia,
          valor: debito?.VlrTotalGuia || 0,
          inscricao: fisico?.Inscricao || 'N/I',
          crc: contribuinte?.CRC,
          nome: contribuinte?.Nome || 'Contribuinte Não Identificado',
          cpfCnpj: contribuinte?.CgcCpf || '---',
        }
      })
      setDebitos(mapped)
    }

    setLoading(false)
  }, [id])

  useEffect(() => {
    loadData()
  }, [loadData])

  const filteredDebitos = useMemo(() => {
    return debitos.filter((d) => {
      if (filters.idGuia) {
        const match = String(d.debito_id) === filters.idGuia
        if (filters.idGuiaExclude ? match : !match) return false
      }
      if (filters.inscricao) {
        const match = d.inscricao.toLowerCase().includes(filters.inscricao.toLowerCase())
        if (filters.inscricaoExclude ? match : !match) return false
      }
      if (filters.contribuinte) {
        const match = d.nome.toLowerCase().includes(filters.contribuinte.toLowerCase())
        if (filters.contribuinteExclude ? match : !match) return false
      }
      if (filters.cpfCnpj) {
        const cleanTarget = String(filters.cpfCnpj).replace(/\D/g, '')
        const cleanSource = String(d.cpfCnpj).replace(/\D/g, '')
        if (cleanTarget) {
          const match = cleanSource.includes(cleanTarget)
          if (filters.cpfCnpjExclude ? match : !match) return false
        }
      }
      if (filters.valorMin) {
        if (d.valor < Number(filters.valorMin)) return false
      }
      if (filters.valorMax) {
        if (d.valor > Number(filters.valorMax)) return false
      }
      return true
    })
  }, [debitos, filters])

  const handleSelectAll = (checked: boolean) => {
    if (checked) setSelectedDebitos(filteredDebitos.map((d) => d.debito_id))
    else setSelectedDebitos([])
  }

  const handleSelectOne = (debitoId: number, checked: boolean) => {
    if (checked) setSelectedDebitos((prev) => [...prev, debitoId])
    else setSelectedDebitos((prev) => prev.filter((x) => x !== debitoId))
  }

  const handleUpdateWallet = async () => {
    if (!editData.nome) return toast.error('Nome é obrigatório')
    setProcessing(true)
    const { error } = await supabase.from('carteiras').update(editData).eq('id', id!)
    if (error) {
      toast.error('Erro ao atualizar carteira')
    } else {
      toast.success('Carteira atualizada!')
      setEditModalOpen(false)
      loadData()
    }
    setProcessing(false)
  }

  const handleDeleteWallet = async () => {
    setProcessing(true)
    await supabase.from('carteiras').update({ status: 'Excluída' }).eq('id', id!)
    await supabase.from('carteira_debitos').delete().eq('carteira_id', id!)
    toast.success('Carteira excluída. Os débitos foram liberados para novas carteiras.')
    navigate('/wallets')
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F9FAFB]">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    )
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full overflow-y-auto">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Link
            to="/wallets"
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Voltar para Carteiras
          </Link>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">{carteira?.nome}</h2>
            {carteira?.status === 'Excluída' && (
              <span className="px-2 py-1 bg-red-100 text-red-700 text-xs font-semibold rounded-full uppercase">
                Excluída
              </span>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Responsável: {carteira?.responsavel || 'Não atribuído'} | Status: {carteira?.status}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {carteira?.status !== 'Excluída' && (
            <>
              <Button variant="outline" className="bg-white" onClick={() => setEditModalOpen(true)}>
                <Edit className="w-4 h-4 mr-2" /> Editar
              </Button>
              <Button
                variant="outline"
                className="bg-white text-destructive border-destructive/30 hover:bg-destructive/10"
                onClick={() => setDeleteModalOpen(true)}
              >
                <Trash2 className="w-4 h-4 mr-2" /> Excluir
              </Button>
            </>
          )}
          <DisparoLoteModal
            carteiraId={id!}
            selectedIds={selectedDebitos}
            onSuccess={() => setSelectedDebitos([])}
          />
          <Link to={`/disparos?carteiraId=${id}`}>
            <Button variant="secondary" className="bg-white">
              <Send className="w-4 h-4 mr-2" /> Histórico
            </Button>
          </Link>
        </div>
      </div>

      <div className="p-6 flex-1 flex flex-col min-h-0 w-full">
        <div className="grid grid-cols-2 md:grid-cols-6 gap-4 mb-6 shrink-0">
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-muted-foreground uppercase">
                Total da Carteira
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">{debitos.length}</div>
              <p className="text-xs text-muted-foreground">
                {formatCurrency(debitos.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-blue-600 uppercase">Em Aberto</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">{debitos.length}</div>
              <p className="text-xs text-muted-foreground">
                {formatCurrency(debitos.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-green-600 uppercase">Pagos</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">0</div>
              <p className="text-xs text-muted-foreground">R$ 0,00</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-orange-600 uppercase">Parcelados</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">0</div>
              <p className="text-xs text-muted-foreground">R$ 0,00</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-red-600 uppercase">Cancelados</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">0</div>
              <p className="text-xs text-muted-foreground">R$ 0,00</p>
            </CardContent>
          </Card>
          {filteredDebitos.length !== debitos.length && (
            <Card className="bg-slate-50 border-primary/20">
              <CardHeader className="pb-2 pt-4 px-4">
                <CardTitle className="text-xs text-primary uppercase">Filtrados</CardTitle>
              </CardHeader>
              <CardContent className="pb-4 px-4">
                <div className="text-2xl font-bold">{filteredDebitos.length}</div>
                <p className="text-xs text-muted-foreground">
                  {formatCurrency(filteredDebitos.reduce((acc, d) => acc + d.valor, 0))}
                </p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="flex items-center gap-2 mb-4 bg-white p-3 border border-border rounded-lg shadow-sm shrink-0">
          <div className="flex-1 text-sm font-medium text-muted-foreground">
            Listando {filteredDebitos.length} débitos
          </div>
          <Sheet open={walletFiltersOpen} onOpenChange={setWalletFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="bg-white">
                <SlidersHorizontal className="w-4 h-4 mr-2" />
                Filtros Avançados
              </Button>
            </SheetTrigger>
            <SheetContent className="w-[400px] sm:w-[540px] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Filtrar Débitos da Carteira</SheetTitle>
                <SheetDescription>Filtre os resultados exibidos na tabela abaixo.</SheetDescription>
              </SheetHeader>
              <div className="py-6 space-y-6">
                <div className="space-y-2">
                  <Label>ID Guia</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Busca Exata"
                      value={filters.idGuia}
                      onChange={(e) => setFilters({ ...filters, idGuia: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.idGuiaExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, idGuiaExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Inscrição</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Contém..."
                      value={filters.inscricao}
                      onChange={(e) => setFilters({ ...filters, inscricao: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.inscricaoExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, inscricaoExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Contribuinte</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Contém nome..."
                      value={filters.contribuinte}
                      onChange={(e) => setFilters({ ...filters, contribuinte: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.contribuinteExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, contribuinteExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>CPF/CNPJ</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Apenas números..."
                      value={filters.cpfCnpj}
                      onChange={(e) => setFilters({ ...filters, cpfCnpj: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.cpfCnpjExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, cpfCnpjExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Valor Total (Faixa)</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      type="number"
                      placeholder="Mínimo"
                      value={filters.valorMin}
                      onChange={(e) => setFilters({ ...filters, valorMin: e.target.value })}
                    />
                    <span className="text-muted-foreground">-</span>
                    <Input
                      type="number"
                      placeholder="Máximo"
                      value={filters.valorMax}
                      onChange={(e) => setFilters({ ...filters, valorMax: e.target.value })}
                    />
                  </div>
                </div>
              </div>
              <SheetFooter>
                <Button
                  variant="outline"
                  onClick={() =>
                    setFilters({
                      idGuia: '',
                      idGuiaExclude: false,
                      inscricao: '',
                      inscricaoExclude: false,
                      contribuinte: '',
                      contribuinteExclude: false,
                      cpfCnpj: '',
                      cpfCnpjExclude: false,
                      valorMin: '',
                      valorMax: '',
                    })
                  }
                >
                  Limpar
                </Button>
                <Button onClick={() => setWalletFiltersOpen(false)}>Concluir</Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>

        <div className="bg-white border border-border rounded-lg shadow-sm flex-1 flex flex-col min-h-0 min-h-[400px]">
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={
                        selectedDebitos.length > 0 &&
                        selectedDebitos.length === filteredDebitos.length
                      }
                      onCheckedChange={(c) => handleSelectAll(!!c)}
                    />
                  </TableHead>
                  <TableHead className="w-[100px]">ID Guia</TableHead>
                  <TableHead>Inscrição</TableHead>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right w-[150px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredDebitos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                      {carteira?.status === 'Excluída'
                        ? 'Os débitos desta carteira foram liberados após a exclusão.'
                        : 'Nenhum débito encontrado.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredDebitos.map((d) => (
                    <TableRow
                      key={d.debito_id}
                      className={selectedDebitos.includes(d.debito_id) ? 'bg-slate-50' : ''}
                    >
                      <TableCell>
                        <Checkbox
                          checked={selectedDebitos.includes(d.debito_id)}
                          onCheckedChange={(c) => handleSelectOne(d.debito_id, !!c)}
                        />
                      </TableCell>
                      <TableCell className="font-mono text-xs">{d.debito_id}</TableCell>
                      <TableCell className="font-mono text-xs">{d.inscricao}</TableCell>
                      <TableCell
                        className="font-medium text-sm max-w-[250px] truncate"
                        title={d.nome}
                      >
                        {d.nome}
                      </TableCell>
                      <TableCell className="text-xs">{d.cpfCnpj}</TableCell>
                      <TableCell className="text-right font-medium">
                        {formatCurrency(d.valor)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 bg-white"
                          onClick={() => setSelectedDebitId(d.debito_id)}
                        >
                          <Eye className="w-3.5 h-3.5 mr-1.5 text-primary" /> Detalhes
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>

      <DebitDetailsSheet
        debitoId={selectedDebitId}
        carteiraId={id!}
        open={!!selectedDebitId}
        onOpenChange={(o) => !o && setSelectedDebitId(null)}
      />

      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Carteira</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                value={editData.nome}
                onChange={(e) => setEditData({ ...editData, nome: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Responsável</Label>
              <Input
                value={editData.responsavel}
                onChange={(e) => setEditData({ ...editData, responsavel: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={editData.status}
                onValueChange={(v) => setEditData({ ...editData, status: v })}
              >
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
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleUpdateWallet} disabled={processing}>
              {processing ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Carteira</DialogTitle>
            <DialogDescription>
              A carteira será marcada como excluída e seus débitos retornarão para a tela de
              Consulta de Débitos para novas associações. O histórico de ações e disparos realizados
              nesta carteira será preservado.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setDeleteModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteWallet} disabled={processing}>
              {processing ? 'Excluindo...' : 'Confirmar Exclusão'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
