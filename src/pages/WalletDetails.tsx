import { useEffect, useState, useMemo } from 'react'
import { useParams, Link } from 'react-router-dom'
import { ArrowLeft, PlayCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { supabase } from '@/lib/supabase/client'
import { useToast } from '@/hooks/use-toast'
import { ActionDialog } from '@/components/debitos/ActionDialog'

export default function WalletDetails() {
  const { id } = useParams()
  const [wallet, setWallet] = useState<any>(null)
  const [debitos, setDebitos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedIds, setSelectedIds] = useState<number[]>([])
  const [isActionDialogOpen, setIsActionDialogOpen] = useState(false)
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
            Fisicos ( IdFisico, Inscricao,
              Fisico_outros ( Crc, EhPrincipal, Contribuintes ( CRC, Nome, CgcCpf ) )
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
      let principalCrc = null,
        contribuinte = null

      if (fisicos && Array.isArray(fisicos.Fisico_outros)) {
        let prin =
          fisicos.Fisico_outros.find(
            (f: any) => f.EhPrincipal && f.EhPrincipal.toUpperCase() === 'SIM',
          ) || fisicos.Fisico_outros[0]
        if (prin) {
          principalCrc = prin.Crc
          contribuinte = Array.isArray(prin.Contribuintes)
            ? prin.Contribuintes[0]
            : prin.Contribuintes
        }
      }

      return {
        IdGuia: d.IdGuia,
        IdFisico: fisicos?.IdFisico,
        Inscricao: fisicos?.Inscricao,
        Tributo: Array.isArray(d.Tributos) ? d.Tributos[0]?.Abreviacao : d.Tributos?.Abreviacao,
        Exercicio: d.ExercicioLancto,
        Valor: d.VlrTotalGuia,
        CRC: principalCrc,
        Nome: contribuinte?.Nome || 'Desconhecido',
        CgcCpf: contribuinte?.CgcCpf || 'N/I',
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
        <div className="flex gap-2">
          <Button
            className="bg-primary text-white"
            disabled={selectedIds.length === 0}
            onClick={() => setIsActionDialogOpen(true)}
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

        <div className="flex-1 bg-white border border-border rounded-lg shadow-sm overflow-hidden flex flex-col">
          <div className="overflow-auto flex-1">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10">
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={
                        mappedDebitos.length > 0 && selectedIds.length === mappedDebitos.length
                      }
                      onCheckedChange={handleSelectAll}
                    />
                  </TableHead>
                  <TableHead>Id Físico</TableHead>
                  <TableHead>Inscrição</TableHead>
                  <TableHead>CRC</TableHead>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Tributo</TableHead>
                  <TableHead>Exercício</TableHead>
                  <TableHead className="text-right">Valor Total</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {mappedDebitos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={9} className="text-center py-8">
                      Nenhum débito encontrado nesta carteira.
                    </TableCell>
                  </TableRow>
                ) : (
                  mappedDebitos.map((debito) => (
                    <TableRow key={debito.IdGuia}>
                      <TableCell>
                        <Checkbox
                          checked={selectedIds.includes(debito.IdGuia)}
                          onCheckedChange={(c) => handleSelectOne(debito.IdGuia, !!c)}
                        />
                      </TableCell>
                      <TableCell>{debito.IdFisico || 'N/I'}</TableCell>
                      <TableCell>{debito.Inscricao || 'N/I'}</TableCell>
                      <TableCell>{debito.CRC || 'N/I'}</TableCell>
                      <TableCell className="font-medium">{debito.Nome}</TableCell>
                      <TableCell>{debito.CgcCpf}</TableCell>
                      <TableCell>{debito.Tributo || 'N/I'}</TableCell>
                      <TableCell>{debito.Exercicio}</TableCell>
                      <TableCell className="text-right font-medium text-destructive">
                        {formatCurrency(debito.Valor)}
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
          <div className="px-4 py-3 border-t bg-slate-50 border-border text-sm text-muted-foreground shrink-0">
            {selectedIds.length} registro(s) selecionado(s) de {mappedDebitos.length}.
          </div>
        </div>
      </div>

      <ActionDialog
        open={isActionDialogOpen}
        onOpenChange={setIsActionDialogOpen}
        selectedIds={selectedIds}
        carteiraId={id || ''}
        onSuccess={() => {
          setIsActionDialogOpen(false)
          setSelectedIds([])
        }}
      />
    </div>
  )
}
