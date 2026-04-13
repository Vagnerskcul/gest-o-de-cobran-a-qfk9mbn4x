import { useEffect, useState } from 'react'
import { Filter, Layers, Clock, User, LayoutGrid, List, ChevronRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { supabase } from '@/lib/supabase/client'
import { format } from 'date-fns'
import { Link, useNavigate } from 'react-router-dom'
import { cn } from '@/lib/utils'

type ViewMode = 'grid' | 'list'

export default function Wallets() {
  const [carteiras, setCarteiras] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [viewMode, setViewMode] = useState<ViewMode>('grid')
  const navigate = useNavigate()

  useEffect(() => {
    fetchCarteiras()
  }, [])

  const fetchCarteiras = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('carteiras')
      .select(`
        id,
        nome,
        responsavel,
        status,
        created_at,
        carteira_debitos (
          debito_id,
          Debitos_imoveis ( VlrTotalGuia )
        )
      `)
      .order('created_at', { ascending: false })

    if (!error && data) {
      const mapped = data.map((c) => {
        const debitos = c.carteira_debitos?.map((cd: any) => cd.Debitos_imoveis) || []
        const total = debitos.reduce((sum: number, d: any) => sum + (d?.VlrTotalGuia || 0), 0)
        // Mock values for now since we don't have these explicitly in schema yet
        const arrecadado = 0
        const parcelado = 0
        const cancelado = 0
        const aReceber = total - arrecadado - parcelado - cancelado

        return {
          ...c,
          qtdDebitos: c.carteira_debitos?.length || 0,
          kpi: { total, arrecadado, parcelado, cancelado, aReceber },
        }
      })
      setCarteiras(mapped)
    }
    setLoading(false)
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  return (
    <div className="p-6 max-w-7xl mx-auto w-full h-full overflow-auto bg-[#F9FAFB]">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Layers className="w-6 h-6 text-primary" /> Gerenciamento de Carteiras
          </h1>
          <p className="text-muted-foreground mt-1">
            Monitore suas carteiras ativas, KPIs e configure ações de cobrança.
          </p>
        </div>
        <div className="flex bg-white rounded-md border p-1 shadow-sm">
          <button
            className={cn(
              'px-3 py-1.5 rounded transition-colors',
              viewMode === 'grid'
                ? 'bg-primary/10 text-primary font-medium'
                : 'text-muted-foreground hover:bg-slate-50',
            )}
            onClick={() => setViewMode('grid')}
            title="Visualização em Cards"
          >
            <LayoutGrid className="w-4 h-4" />
          </button>
          <button
            className={cn(
              'px-3 py-1.5 rounded transition-colors',
              viewMode === 'list'
                ? 'bg-primary/10 text-primary font-medium'
                : 'text-muted-foreground hover:bg-slate-50',
            )}
            onClick={() => setViewMode('list')}
            title="Visualização em Lista"
          >
            <List className="w-4 h-4" />
          </button>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando carteiras...</div>
      ) : (
        <>
          {viewMode === 'grid' ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {carteiras.map((carteira) => (
                <Card
                  key={carteira.id}
                  className="hover:shadow-md transition-all cursor-pointer group border-border/50 bg-white"
                  onClick={() => navigate(`/wallets/${carteira.id}`)}
                >
                  <CardHeader className="pb-3 border-b border-border/40">
                    <div className="flex justify-between items-start">
                      <CardTitle className="text-lg leading-tight group-hover:text-primary transition-colors">
                        {carteira.nome}
                      </CardTitle>
                      <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full">
                        {carteira.status}
                      </span>
                    </div>
                    <CardDescription className="flex items-center justify-between mt-1">
                      <span className="flex items-center gap-1">
                        <Clock className="w-3 h-3" />{' '}
                        {format(new Date(carteira.created_at), 'dd/MM/yyyy')}
                      </span>
                      <span className="flex items-center gap-1">
                        <User className="w-3 h-3" /> {carteira.responsavel || 'Não atribuído'}
                      </span>
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="pt-4">
                    <div className="grid grid-cols-2 gap-3 mb-4">
                      <div className="flex flex-col">
                        <span className="text-xs text-muted-foreground uppercase font-semibold">
                          Valor Total
                        </span>
                        <span className="font-bold text-slate-800">
                          {formatCurrency(carteira.kpi.total)}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs text-muted-foreground uppercase font-semibold">
                          A Receber
                        </span>
                        <span className="font-bold text-destructive">
                          {formatCurrency(carteira.kpi.aReceber)}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs text-muted-foreground uppercase font-semibold">
                          Arrecadado
                        </span>
                        <span className="font-semibold text-emerald-600">
                          {formatCurrency(carteira.kpi.arrecadado)}
                        </span>
                      </div>
                      <div className="flex flex-col">
                        <span className="text-xs text-muted-foreground uppercase font-semibold">
                          Total de Débitos
                        </span>
                        <span className="font-semibold text-slate-700">{carteira.qtdDebitos}</span>
                      </div>
                    </div>
                    <div className="mt-2">
                      <Button
                        variant="outline"
                        className="w-full text-primary border-primary/20 hover:bg-primary/5 justify-between group-hover:border-primary/40"
                      >
                        Acessar Carteira <ChevronRight className="w-4 h-4" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
              <Link to="/">
                <Card className="h-full border-dashed bg-slate-50 flex items-center justify-center text-muted-foreground hover:bg-primary/5 hover:text-primary transition-colors min-h-[250px] shadow-none cursor-pointer">
                  <div className="flex flex-col items-center gap-2 p-6 text-center">
                    <Filter className="w-8 h-8 mb-2 opacity-50" />
                    <p className="font-medium">Criar Nova Carteira</p>
                    <p className="text-xs opacity-70">
                      Vá até a tela de busca e selecione os débitos desejados.
                    </p>
                  </div>
                </Card>
              </Link>
            </div>
          ) : (
            <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden">
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead>Nome</TableHead>
                    <TableHead>Responsável</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Qtd Débitos</TableHead>
                    <TableHead className="text-right">Valor Total</TableHead>
                    <TableHead className="text-right">Arrecadado</TableHead>
                    <TableHead className="text-right">A Receber</TableHead>
                    <TableHead className="w-[100px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {carteiras.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={8} className="text-center py-8 text-muted-foreground">
                        Nenhuma carteira encontrada.
                      </TableCell>
                    </TableRow>
                  ) : (
                    carteiras.map((carteira) => (
                      <TableRow key={carteira.id} className="hover:bg-slate-50/50">
                        <TableCell className="font-medium text-slate-800">
                          {carteira.nome}
                        </TableCell>
                        <TableCell>{carteira.responsavel || 'N/I'}</TableCell>
                        <TableCell>
                          <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full">
                            {carteira.status}
                          </span>
                        </TableCell>
                        <TableCell className="text-right">{carteira.qtdDebitos}</TableCell>
                        <TableCell className="text-right font-medium">
                          {formatCurrency(carteira.kpi.total)}
                        </TableCell>
                        <TableCell className="text-right text-emerald-600">
                          {formatCurrency(carteira.kpi.arrecadado)}
                        </TableCell>
                        <TableCell className="text-right text-destructive font-medium">
                          {formatCurrency(carteira.kpi.aReceber)}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button
                            size="sm"
                            variant="ghost"
                            onClick={() => navigate(`/wallets/${carteira.id}`)}
                          >
                            Acessar <ChevronRight className="w-4 h-4 ml-1" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </>
      )}
    </div>
  )
}
