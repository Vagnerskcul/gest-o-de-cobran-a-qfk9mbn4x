import { UploadCloud, FileSpreadsheet, CheckCircle2 } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'

export default function Ingestion() {
  return (
    <div className="p-6 max-w-4xl mx-auto w-full flex flex-col items-center justify-center min-h-[80vh]">
      <div className="text-center mb-8">
        <h1 className="text-2xl font-bold text-foreground">Importação de Dados</h1>
        <p className="text-muted-foreground mt-2">
          Faça o upload do seu arquivo CSV com a base de devedores e dívidas.
        </p>
      </div>

      <Card className="w-full border-dashed border-2 border-primary/30 bg-primary/5 hover:bg-primary/10 transition-colors cursor-pointer">
        <CardContent className="flex flex-col items-center justify-center py-20 px-6 text-center">
          <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center shadow-sm mb-6">
            <UploadCloud className="w-8 h-8 text-primary" />
          </div>
          <h3 className="text-xl font-semibold mb-2">Arraste e solte o seu arquivo aqui</h3>
          <p className="text-sm text-muted-foreground mb-6">
            ou clique para procurar no seu computador (máx 50MB, .csv)
          </p>
          <Button className="bg-primary hover:bg-primary/90 text-white px-8">
            Selecionar Arquivo
          </Button>
        </CardContent>
      </Card>

      <div className="w-full mt-12">
        <h3 className="text-sm font-semibold text-muted-foreground mb-4 uppercase tracking-wider">
          Histórico de Importações
        </h3>
        <div className="bg-white rounded-lg border shadow-sm divide-y">
          <div className="p-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <FileSpreadsheet className="w-5 h-5 text-emerald-600" />
              <div>
                <p className="font-medium text-sm">base_devedores_jan2025.csv</p>
                <p className="text-xs text-muted-foreground">Hoje, 14:30 • 15.420 registros</p>
              </div>
            </div>
            <div className="flex items-center gap-2 text-emerald-600 text-sm font-medium">
              <CheckCircle2 className="w-4 h-4" /> Concluído
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
