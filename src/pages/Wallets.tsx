import { useEffect, useState } from 'react'
import { Filter, Layers, Clock, User, CheckCircle2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { supabase } from '@/lib/supabase/client'
import { format } from 'date-fns'
import { Link } from 'react-router-dom'

export default function Wallets() {
  const [carteiras, setCarteiras] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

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
        carteira_debitos ( count )
      `)
      .order('created_at', { ascending: false })

    if (!error && data) {
      setCarteiras(data)
    }
    setLoading(false)
  }

  return (
    <div className="p-6 max-w-6xl mx-auto w-full h-full overflow-auto bg-[#F9FAFB]">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Layers className="w-6 h-6 text-primary" /> Gerenciamento de Carteiras
          </h1>
          <p className="text-muted-foreground mt-1">
            Monitore suas carteiras ativas e configure ações de cobrança.
          </p>
        </div>
      </div>

      {loading ? (
        <div className="text-center py-12 text-muted-foreground">Carregando carteiras...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {carteiras.map((carteira) => {
            const qtdDebitos = carteira.carteira_debitos?.[0]?.count || 0

            return (
              <Card key={carteira.id} className="hover:shadow-md transition-shadow">
                <CardHeader className="pb-3 border-b border-border/50">
                  <div className="flex justify-between items-start">
                    <CardTitle className="text-lg leading-tight">{carteira.nome}</CardTitle>
                    <span className="px-2 py-1 bg-primary/10 text-primary text-xs font-medium rounded-full">
                      {carteira.status}
                    </span>
                  </div>
                  <CardDescription className="flex items-center gap-1 mt-1">
                    <Clock className="w-3 h-3" /> Criada em{' '}
                    {format(new Date(carteira.created_at), 'dd/MM/yyyy')}
                  </CardDescription>
                </CardHeader>
                <CardContent className="pt-4">
                  <div className="space-y-3">
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <Layers className="w-4 h-4" /> Total de Débitos
                      </span>
                      <span className="font-bold">{qtdDebitos}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                      <span className="text-muted-foreground flex items-center gap-1">
                        <User className="w-4 h-4" /> Responsável
                      </span>
                      <span className="font-medium text-slate-700">
                        {carteira.responsavel || 'Não atribuído'}
                      </span>
                    </div>
                  </div>
                  <div className="mt-6 flex gap-2">
                    <Button
                      variant="outline"
                      className="w-full text-primary border-primary/20 hover:bg-primary/5"
                    >
                      Configurar Ações
                    </Button>
                    <Button variant="ghost" size="icon" className="shrink-0 text-muted-foreground">
                      <CheckCircle2 className="w-5 h-5" />
                    </Button>
                  </div>
                </CardContent>
              </Card>
            )
          })}

          <Link to="/">
            <Card className="h-full border-dashed bg-slate-50 flex items-center justify-center text-muted-foreground hover:bg-slate-100 hover:text-foreground transition-colors min-h-[250px] shadow-none cursor-pointer">
              <div className="flex flex-col items-center gap-2 p-6">
                <Filter className="w-8 h-8 mb-2 opacity-50 text-primary" />
                <p className="font-medium text-slate-700">Acesse a Busca</p>
                <p className="text-xs opacity-70 text-center">
                  Para criar uma nova carteira, vá até a tela de busca e selecione os débitos
                  desejados.
                </p>
              </div>
            </Card>
          </Link>
        </div>
      )}
    </div>
  )
}
