import { Filter, Layers, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Progress } from '@/components/ui/progress'

export default function Wallets() {
  return (
    <div className="p-6 max-w-6xl mx-auto w-full">
      <div className="flex items-center justify-between mb-8">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <Layers className="w-6 h-6 text-primary" /> Gerenciamento de Carteiras
          </h1>
          <p className="text-muted-foreground mt-1">
            Crie e segmente seu repositório de dívidas para ações focadas.
          </p>
        </div>
        <Button className="bg-primary text-white">
          <Plus className="w-4 h-4 mr-2" /> Nova Carteira
        </Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">2025 Imobiliário (Valid I-O)</CardTitle>
            <CardDescription>Criada em 10/01/2025</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Total de devedores</span>
                <span className="font-semibold">86</span>
              </div>
              <div className="flex justify-between text-sm">
                <span className="text-muted-foreground">Valor em aberto</span>
                <span className="font-semibold">R$ 142.500,00</span>
              </div>
              <div className="space-y-1.5 pt-2">
                <div className="flex justify-between text-xs text-muted-foreground">
                  <span>Recuperação</span>
                  <span>12%</span>
                </div>
                <Progress value={12} className="h-2" />
              </div>
            </div>
            <Button variant="outline" className="w-full mt-6 text-primary border-primary/20">
              Acessar Carteira
            </Button>
          </CardContent>
        </Card>

        <Card className="border-dashed bg-slate-50 flex items-center justify-center text-muted-foreground hover:bg-slate-100 hover:text-foreground transition-colors cursor-pointer min-h-[250px]">
          <div className="flex flex-col items-center gap-2">
            <Filter className="w-8 h-8 mb-2 opacity-50" />
            <p className="font-medium">Criar segmentação</p>
            <p className="text-xs opacity-70 text-center px-6">
              Use filtros avançados para isolar dívidas específicas.
            </p>
          </div>
        </Card>
      </div>
    </div>
  )
}
