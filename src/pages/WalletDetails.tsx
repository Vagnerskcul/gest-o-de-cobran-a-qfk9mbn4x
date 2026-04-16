import { useEffect, useState, useCallback } from 'react'
import { useParams, Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, Loader2, Send } from 'lucide-react'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { DisparoManualModal } from '@/components/DisparoManualModal'

export default function WalletDetails() {
  const { id } = useParams<{ id: string }>()
  const [carteira, setCarteira] = useState<any>(null)
  const [debitos, setDebitos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const loadData = useCallback(async () => {
    if (!id) return
    setLoading(true)

    // Load wallet info
    const { data: cartData } = await supabase.from('carteiras').select('*').eq('id', id).single()
    setCarteira(cartData)

    // Load debts directly tied to wallet
    const { data: cartDebitos } = await supabase
      .from('carteira_debitos')
      .select(`
        debito_id,
        Debitos_imoveis (
          IdGuia,
          VlrTotalGuia,
          Fisicos (
            Inscricao,
            Fisico_outros (
              EhPrincipal,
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

        const principal =
          fisicoOutros.find((fo: any) => fo.EhPrincipal === 'SIM') || fisicoOutros[0]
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
            Visualize os débitos desta carteira e inicie disparos manuais personalizados.
          </p>
        </div>
        <div className="flex gap-3">
          <Link to={`/disparos?carteiraId=${id}`}>
            <Button variant="secondary" className="bg-white">
              <Send className="w-4 h-4 mr-2" /> Histórico de Disparos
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
                  <TableHead className="w-[100px]">ID Guia</TableHead>
                  <TableHead>Inscrição</TableHead>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead className="text-right">Valor</TableHead>
                  <TableHead className="text-right w-[180px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {debitos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="h-32 text-center text-muted-foreground">
                      Nenhum débito encontrado nesta carteira.
                    </TableCell>
                  </TableRow>
                ) : (
                  debitos.map((d) => (
                    <TableRow key={d.debito_id}>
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
                        {d.crc ? (
                          <DisparoManualModal
                            debitoId={d.debito_id!}
                            carteiraId={id!}
                            contribuinteCrc={d.crc}
                            contribuinteNome={d.nome}
                          />
                        ) : (
                          <span className="text-xs text-muted-foreground italic">Sem CRC</span>
                        )}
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
