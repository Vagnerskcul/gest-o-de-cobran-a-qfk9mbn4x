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

export default function WalletDetails() {
  const { id } = useParams<{ id: string }>()
  const [carteira, setCarteira] = useState<any>(null)
  const [debitos, setDebitos] = useState<any[]>([])
  const [selectedDebitos, setSelectedDebitos] = useState<number[]>([])
  const [loading, setLoading] = useState(true)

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

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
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

      <div className="p-6 flex-1 flex flex-col min-h-0 w-full overflow-hidden">
        <div className="bg-white border border-border rounded-lg shadow-sm flex-1 flex flex-col min-h-0">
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
                          <Link to={`/regua?carteiraId=${id}&debitoId=${d.debito_id}`}>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 bg-white px-2"
                              title="Régua de Cobrança"
                            >
                              <ListChecks className="w-4 h-4 text-slate-600" />
                            </Button>
                          </Link>
                          {d.crc ? (
                            <DisparoManualModal
                              debitoId={d.debito_id!}
                              carteiraId={id!}
                              contribuinteCrc={d.crc}
                              contribuinteNome={d.nome}
                            />
                          ) : (
                            <span className="text-xs text-muted-foreground italic self-center px-2">
                              Sem CRC
                            </span>
                          )}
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
    </div>
  )
}
