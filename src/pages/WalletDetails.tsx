import { useEffect, useState, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, Loader2, Send, ListChecks } from 'lucide-react'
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
import { DisparoManualModal } from '@/components/DisparoManualModal'
import { DisparoLoteModal } from '@/components/DisparoLoteModal'
import { DebitDetailsSheet } from '@/components/DebitDetailsSheet'
import { Eye } from 'lucide-react'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'

export default function WalletDetails() {
  const { id } = useParams<{ id: string }>()
  const [carteira, setCarteira] = useState<any>(null)
  const [debitos, setDebitos] = useState<any[]>([])
  const [selectedDebitos, setSelectedDebitos] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDebitId, setSelectedDebitId] = useState<number | null>(null)

  const loadData = useCallback(async () => {
    if (!id) return
    setLoading(true)

    const { data: cartData } = await supabase.from('carteiras').select('*').eq('id', id).single()
    setCarteira(cartData)

    const { data: cartDebitos } = await supabase
      .from('carteira_debitos')
      .select(`
        debito_id,
        Debitos_imoveis (
          IdGuia,
          ExercicioLancto,
          VlrTotalGuia,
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
      const mapped = cartDebitos.map((item) => {
        const debito = item.Debitos_imoveis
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
        if (!principal && exercicio) {
          principal = fisicoOutros.find((fo: any) => {
            if (fo.DtSaida) {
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

  const handleSelectAll = (checked: boolean) => {
    if (checked) {
      setSelectedDebitos(debitos.map((d) => d.debito_id))
    } else {
      setSelectedDebitos([])
    }
  }

  const handleSelectOne = (id: number, checked: boolean) => {
    if (checked) {
      setSelectedDebitos((prev) => [...prev, id])
    } else {
      setSelectedDebitos((prev) => prev.filter((x) => x !== id))
    }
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

  const stats = {
    total: { qtd: debitos.length, valor: debitos.reduce((acc, d) => acc + d.valor, 0) },
    emAberto: { qtd: debitos.length, valor: debitos.reduce((acc, d) => acc + d.valor, 0) },
    pagos: { qtd: 0, valor: 0 },
    parcelados: { qtd: 0, valor: 0 },
    baixados: { qtd: 0, valor: 0 },
  }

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
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            {carteira?.nome || 'Detalhes da Carteira'}
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Visualize os débitos desta carteira e inicie disparos em lote ou manuais.
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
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
        <div className="grid grid-cols-2 md:grid-cols-5 gap-4 mb-6 shrink-0">
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-muted-foreground uppercase">
                Total da Carteira
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">{stats.total.qtd}</div>
              <p className="text-xs text-muted-foreground">{formatCurrency(stats.total.valor)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-blue-600 uppercase">Em Aberto</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">{stats.emAberto.qtd}</div>
              <p className="text-xs text-muted-foreground">
                {formatCurrency(stats.emAberto.valor)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-emerald-600 uppercase">Pagos</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">{stats.pagos.qtd}</div>
              <p className="text-xs text-muted-foreground">{formatCurrency(stats.pagos.valor)}</p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-amber-600 uppercase">Parcelados</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">{stats.parcelados.qtd}</div>
              <p className="text-xs text-muted-foreground">
                {formatCurrency(stats.parcelados.valor)}
              </p>
            </CardContent>
          </Card>
          <Card>
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-xs text-slate-500 uppercase">Baixados</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-2xl font-bold">{stats.baixados.qtd}</div>
              <p className="text-xs text-muted-foreground">
                {formatCurrency(stats.baixados.valor)}
              </p>
            </CardContent>
          </Card>
        </div>

        <div className="bg-white border border-border rounded-lg shadow-sm flex-1 flex flex-col min-h-0 min-h-[400px]">
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                <TableRow>
                  <TableHead className="w-12">
                    <Checkbox
                      checked={
                        selectedDebitos.length > 0 && selectedDebitos.length === debitos.length
                      }
                      onCheckedChange={(c) => handleSelectAll(!!c)}
                    />
                  </TableHead>
                  <TableHead className="w-[100px]">ID Guia</TableHead>
                  <TableHead>Inscrição</TableHead>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right w-[200px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {debitos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                      Nenhum débito encontrado nesta carteira.
                    </TableCell>
                  </TableRow>
                ) : (
                  debitos.map((d) => (
                    <TableRow
                      key={d.debito_id}
                      className={selectedDebitos.includes(d.debito_id) ? 'bg-slate-50/50' : ''}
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
                        {new Intl.NumberFormat('pt-BR', {
                          style: 'currency',
                          currency: 'BRL',
                        }).format(d.valor)}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 bg-white"
                            onClick={() => setSelectedDebitId(d.debito_id)}
                          >
                            <Eye className="w-3.5 h-3.5 mr-1.5 text-primary" /> Detalhes
                          </Button>
                        </div>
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
    </div>
  )
}
