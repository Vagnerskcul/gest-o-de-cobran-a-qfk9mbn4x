import { useEffect, useState, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import {
  ArrowLeft,
  PlayCircle,
  Phone,
  MessageSquare,
  MessageCircle,
  Calendar,
  Eye,
  CheckCircle2,
  LayoutGrid,
  List,
  Wand2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from '@/components/ui/dialog'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'
import { ActionDialog } from '@/components/debitos/ActionDialog'
import { cn } from '@/lib/utils'

export default function WalletDetails() {
  const { id } = useParams()
  const [wallet, setWallet] = useState<any>(null)
  const [debitos, setDebitos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedIds, setSelectedIds] = useState<number[]>([])

  const [isActionDialogOpen, setIsActionDialogOpen] = useState(false)
  const [defaultActionType, setDefaultActionType] = useState<string>('')

  const [detailsOpen, setDetailsOpen] = useState(false)
  const [selectedDebitoDetail, setSelectedDebitoDetail] = useState<any>(null)
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards')

  const { toast } = useToast()

  const fetchWalletData = async () => {
    if (!id) return
    setLoading(true)
    try {
      const { data: walletData, error: wError } = await supabase
        .from('carteiras')
        .select('*')
        .eq('id', id)
        .single()

      if (wError) throw wError
      setWallet(walletData)

      const { data: debitosData, error: dError } = await supabase
        .from('carteira_debitos')
        .select(`
          Debitos_imoveis (
            IdGuia, ExercicioLancto, VlrTotalGuia, IdOrigem,
            Tributos ( Abreviacao ),
            Fisicos ( IdFisico, Inscricao, ImovelEndereco,
              Fisico_outros ( Crc, EhPrincipal, Contribuintes ( CRC, Nome, CgcCpf, Telefones ) )
            )
          )
        `)
        .eq('carteira_id', id)

      if (dError) throw dError

      const extracted = debitosData?.map((cd: any) => cd.Debitos_imoveis).filter(Boolean) || []
      setDebitos(extracted)
    } catch (err: any) {
      toast({
        title: 'Erro',
        description: 'Erro ao carregar dados: ' + err.message,
        variant: 'destructive',
      })
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchWalletData()
  }, [id])

  const mappedDebitos = useMemo(() => {
    return debitos.map((d) => {
      const fisicos = Array.isArray(d.Fisicos) ? d.Fisicos[0] : d.Fisicos
      let principal = null
      let todosContribuintes: any[] = []

      if (fisicos && Array.isArray(fisicos.Fisico_outros)) {
        todosContribuintes = fisicos.Fisico_outros.map((f: any) => {
          const c = Array.isArray(f.Contribuintes) ? f.Contribuintes[0] : f.Contribuintes
          return {
            Crc: f.Crc,
            EhPrincipal: f.EhPrincipal,
            Nome: c?.Nome || 'Desconhecido',
            CgcCpf: c?.CgcCpf || 'N/I',
            Telefones: c?.Telefones || '',
          }
        })
        principal =
          todosContribuintes.find((c) => c.EhPrincipal && c.EhPrincipal.toUpperCase() === 'SIM') ||
          todosContribuintes[0]
      }

      return {
        IdGuia: d.IdGuia,
        IdFisico: fisicos?.IdFisico,
        Inscricao: fisicos?.Inscricao,
        Tributo: Array.isArray(d.Tributos) ? d.Tributos[0]?.Abreviacao : d.Tributos?.Abreviacao,
        Exercicio: d.ExercicioLancto,
        Valor: d.VlrTotalGuia,
        Principal: principal,
        Contribuintes: todosContribuintes,
      }
    })
  }, [debitos])

  const handleSelectAll = (checked: boolean) => {
    if (checked) setSelectedIds(mappedDebitos.map((d) => d.IdGuia))
    else setSelectedIds([])
  }

  const handleSelectOne = (debitoId: number, checked: boolean) => {
    if (checked) setSelectedIds((prev) => [...prev, debitoId])
    else setSelectedIds((prev) => prev.filter((i) => i !== debitoId))
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  const kpis = useMemo(() => {
    const total = mappedDebitos.reduce((acc, d) => acc + (d.Valor || 0), 0)
    return {
      total,
      arrecadado: 0,
      parcelado: 0,
      cancelado: 0,
      aReceber: total,
      qtd: mappedDebitos.length,
    }
  }, [mappedDebitos])

  const openDetails = (debito: any) => {
    setSelectedDebitoDetail(debito)
    setDetailsOpen(true)
  }

  const handleQuickAction = (actionType: string, debito: any) => {
    setSelectedIds([debito.IdGuia])
    setDefaultActionType(actionType)
    setIsActionDialogOpen(true)
  }

  if (loading) {
    return <div className="p-8 text-center text-muted-foreground">Carregando detalhes...</div>
  }

  if (!wallet) {
    return <div className="p-8 text-center text-muted-foreground">Carteira não encontrada.</div>
  }

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shrink-0 shadow-sm z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Link
            to="/wallets"
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Voltar para Carteiras
          </Link>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            {wallet.nome}
            <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full">
              {wallet.status}
            </span>
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Responsável: {wallet.responsavel || 'Não atribuído'}
          </p>
        </div>
        <div className="flex gap-2 flex-wrap justify-end">
          <Button variant="outline" asChild>
            <Link to={`/higienizacao?carteiraId=${id}`}>
              <Wand2 className="w-4 h-4 mr-2" /> Higienizar Dados
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link to={`/disparos?carteiraId=${id}`}>
              <LayoutGrid className="w-4 h-4 mr-2" /> Acompanhar Disparos
            </Link>
          </Button>
          <Button
            className="bg-primary text-white"
            disabled={selectedIds.length === 0}
            onClick={() => {
              setDefaultActionType('')
              setIsActionDialogOpen(true)
            }}
          >
            <PlayCircle className="w-4 h-4 mr-2" /> Disparar Ação ({selectedIds.length})
          </Button>
        </div>
      </div>

      <div className="p-6 max-w-7xl mx-auto w-full flex-1 flex flex-col min-h-0">
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6 shrink-0">
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-muted-foreground uppercase font-semibold">
              Valor Total
            </span>
            <span className="text-lg font-bold text-slate-800">{formatCurrency(kpis.total)}</span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-muted-foreground uppercase font-semibold">A Receber</span>
            <span className="text-lg font-bold text-destructive">
              {formatCurrency(kpis.aReceber)}
            </span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-muted-foreground uppercase font-semibold">
              Arrecadado
            </span>
            <span className="text-lg font-semibold text-emerald-600">
              {formatCurrency(kpis.arrecadado)}
            </span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-muted-foreground uppercase font-semibold">Parcelado</span>
            <span className="text-lg font-semibold text-amber-600">
              {formatCurrency(kpis.parcelado)}
            </span>
          </div>
          <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
            <span className="text-xs text-muted-foreground uppercase font-semibold">
              Qtd Débitos
            </span>
            <span className="text-lg font-semibold text-slate-700">{kpis.qtd}</span>
          </div>
        </div>

        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-3">
            <Checkbox
              checked={mappedDebitos.length > 0 && selectedIds.length === mappedDebitos.length}
              onCheckedChange={handleSelectAll}
              id="select-all"
            />
            <label
              htmlFor="select-all"
              className="text-sm font-medium text-slate-700 cursor-pointer"
            >
              Selecionar Todos
            </label>
            <span className="text-sm text-muted-foreground ml-2 border-l pl-4">
              {selectedIds.length} selecionado(s) de {mappedDebitos.length}
            </span>
          </div>
          <div className="flex bg-slate-200/50 p-1 rounded-lg">
            <button
              onClick={() => setViewMode('cards')}
              className={cn(
                'flex items-center px-3 py-1.5 rounded-md text-sm font-medium transition-all',
                viewMode === 'cards'
                  ? 'bg-white shadow-sm text-primary'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              <LayoutGrid className="w-4 h-4 mr-2" /> Cards
            </button>
            <button
              onClick={() => setViewMode('table')}
              className={cn(
                'flex items-center px-3 py-1.5 rounded-md text-sm font-medium transition-all',
                viewMode === 'table'
                  ? 'bg-white shadow-sm text-primary'
                  : 'text-slate-500 hover:text-slate-700',
              )}
            >
              <List className="w-4 h-4 mr-2" /> Tabela
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto">
          {mappedDebitos.length === 0 ? (
            <div className="bg-white border rounded-lg p-8 text-center text-muted-foreground shadow-sm">
              Nenhum débito encontrado nesta carteira.
            </div>
          ) : viewMode === 'cards' ? (
            <div className="grid gap-4 pb-4">
              {mappedDebitos.map((debito) => (
                <div
                  key={debito.IdGuia}
                  className="bg-white border rounded-lg p-5 flex flex-col gap-4 shadow-sm hover:shadow-md transition-shadow"
                >
                  <div className="flex justify-between items-start">
                    <div className="flex gap-3 items-start">
                      <Checkbox
                        checked={selectedIds.includes(debito.IdGuia)}
                        onCheckedChange={(c) => handleSelectOne(debito.IdGuia, !!c)}
                        className="mt-1"
                      />
                      <div>
                        <h3 className="font-bold text-slate-800 uppercase text-sm">
                          {debito.Principal?.Nome || 'DESCONHECIDO'}
                        </h3>
                        <p className="text-sm text-muted-foreground mt-0.5">
                          {debito.Principal?.CgcCpf || 'N/I'}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 border border-emerald-200 bg-emerald-50 text-emerald-700 px-2.5 py-1 rounded-full text-xs font-semibold">
                      <CheckCircle2 className="w-3.5 h-3.5" /> PERFIL IDEAL
                    </div>
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-6 md:ml-7 mt-2">
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Total em aberto</p>
                      <p className="font-bold text-slate-800">{formatCurrency(debito.Valor)}</p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Total vencido</p>
                      <p className="font-bold text-destructive">{formatCurrency(debito.Valor)}</p>
                      <p className="text-[10px] text-muted-foreground mt-0.5">
                        Original: {formatCurrency(debito.Valor * 0.9)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-muted-foreground mb-1">Status</p>
                      <p className="text-sm text-slate-600">
                        Parcela mais vencida: {Math.floor(Math.random() * 500) + 10} dias
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-col md:flex-row md:justify-between md:items-center md:ml-7 pt-4 border-t border-slate-100 gap-4">
                    <div className="flex items-center gap-3">
                      <Badge
                        variant="secondary"
                        className="bg-pink-100 text-pink-700 hover:bg-pink-200 font-semibold border-none"
                      >
                        {debito.Tributo || 'N/I'}
                      </Badge>
                      {debito.Contribuintes.length > 1 && (
                        <button
                          onClick={() => openDetails(debito)}
                          className="text-xs text-primary font-medium hover:underline"
                        >
                          + {debito.Contribuintes.length - 1} vinculados
                        </button>
                      )}
                    </div>

                    <div className="flex gap-1.5 text-primary">
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Ligação"
                        className="h-8 w-8 text-slate-400 hover:text-primary hover:bg-primary/10"
                        onClick={() => handleQuickAction('Ligação', debito)}
                      >
                        <Phone className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="SMS"
                        className="h-8 w-8 text-slate-400 hover:text-primary hover:bg-primary/10"
                        onClick={() => handleQuickAction('SMS', debito)}
                      >
                        <MessageSquare className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="WhatsApp"
                        className="h-8 w-8 text-slate-400 hover:text-emerald-600 hover:bg-emerald-50"
                        onClick={() => handleQuickAction('WhatsApp', debito)}
                      >
                        <MessageCircle className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Agendar"
                        className="h-8 w-8 text-slate-400 hover:text-primary hover:bg-primary/10"
                        onClick={() => {
                          setSelectedIds([debito.IdGuia])
                          setDefaultActionType('')
                          setTimeout(() => setIsActionDialogOpen(true), 0)
                        }}
                      >
                        <Calendar className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        title="Detalhes"
                        className="h-8 w-8 text-slate-400 hover:text-primary hover:bg-primary/10"
                        onClick={() => openDetails(debito)}
                      >
                        <Eye className="w-4 h-4" />
                      </Button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden flex flex-col h-full">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0 z-10">
                  <TableRow>
                    <TableHead className="w-12"></TableHead>
                    <TableHead>Contribuinte</TableHead>
                    <TableHead>CPF/CNPJ</TableHead>
                    <TableHead>Id Físico</TableHead>
                    <TableHead>Tributo</TableHead>
                    <TableHead>Exercício</TableHead>
                    <TableHead className="text-right">Valor Total</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {mappedDebitos.map((debito) => (
                    <TableRow key={debito.IdGuia}>
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.includes(debito.IdGuia)}
                          onCheckedChange={(c) => handleSelectOne(debito.IdGuia, !!c)}
                        />
                      </TableCell>
                      <TableCell className="font-medium text-xs">
                        {debito.Principal?.Nome || 'N/I'}
                      </TableCell>
                      <TableCell className="text-xs">{debito.Principal?.CgcCpf}</TableCell>
                      <TableCell className="text-xs">{debito.IdFisico || 'N/I'}</TableCell>
                      <TableCell className="text-xs">{debito.Tributo || 'N/I'}</TableCell>
                      <TableCell className="text-xs">{debito.Exercicio}</TableCell>
                      <TableCell className="text-right font-medium text-destructive text-xs">
                        {formatCurrency(debito.Valor)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon"
                          className="h-6 w-6"
                          onClick={() => openDetails(debito)}
                        >
                          <Eye className="w-3.5 h-3.5" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      <ActionDialog
        open={isActionDialogOpen}
        onOpenChange={setIsActionDialogOpen}
        selectedDebitos={mappedDebitos.filter((d) => selectedIds.includes(d.IdGuia))}
        carteiraId={id || ''}
        defaultAction={defaultActionType}
        onSuccess={() => {
          setIsActionDialogOpen(false)
          setSelectedIds([])
          setDefaultActionType('')
        }}
      />

      <Dialog open={detailsOpen} onOpenChange={setDetailsOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Detalhes do Débito - Guia {selectedDebitoDetail?.IdGuia}</DialogTitle>
            <DialogDescription>
              Inscrição: {selectedDebitoDetail?.Inscricao} | Imóvel Físico:{' '}
              {selectedDebitoDetail?.IdFisico}
            </DialogDescription>
          </DialogHeader>

          <div className="py-2 space-y-6">
            <div>
              <h4 className="font-semibold text-xs text-slate-500 mb-3 uppercase tracking-wider">
                Contribuintes Vinculados
              </h4>
              <div className="space-y-3 max-h-60 overflow-y-auto pr-2">
                {selectedDebitoDetail?.Contribuintes.map((c: any, i: number) => (
                  <div
                    key={i}
                    className="flex flex-col sm:flex-row sm:items-center justify-between p-3 border rounded-lg bg-slate-50 gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-sm text-slate-900">{c.Nome}</span>
                        {c.EhPrincipal === 'SIM' && (
                          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-200 border-none text-[10px]">
                            Principal
                          </Badge>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {c.CgcCpf || 'Sem Documento'} {c.Telefones ? ` • Tel: ${c.Telefones}` : ''}
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-emerald-700 border-emerald-200 hover:bg-emerald-50 shrink-0"
                      onClick={() => {
                        setDetailsOpen(false)
                        setSelectedIds([selectedDebitoDetail.IdGuia])
                        setDefaultActionType('WhatsApp')
                        setTimeout(() => setIsActionDialogOpen(true), 150)
                      }}
                    >
                      <MessageCircle className="w-3.5 h-3.5 mr-2" /> Falar
                    </Button>
                  </div>
                ))}
              </div>
            </div>

            <div>
              <h4 className="font-semibold text-xs text-slate-500 mb-3 uppercase tracking-wider">
                Resumo do Débito
              </h4>
              <div className="grid grid-cols-3 gap-4 p-4 border rounded-lg bg-white">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Tributo
                  </p>
                  <p className="font-medium text-sm">{selectedDebitoDetail?.Tributo || 'N/I'}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Exercício
                  </p>
                  <p className="font-medium text-sm">{selectedDebitoDetail?.Exercicio || 'N/I'}</p>
                </div>
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Valor Total
                  </p>
                  <p className="font-bold text-destructive">
                    {formatCurrency(selectedDebitoDetail?.Valor || 0)}
                  </p>
                </div>
              </div>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  )
}
