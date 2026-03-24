import {
  X,
  Phone,
  MessageSquare,
  Smartphone,
  Handshake,
  CheckCircle2,
  CalendarHeart,
  Tags,
  FileOutput,
  FileDigit,
  Ban,
  AlertOctagon,
  CalendarPlus,
  Smile,
} from 'lucide-react'
import { Debtor } from '@/lib/mock'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { toast } from 'sonner'
import { ScrollArea } from '@/components/ui/scroll-area'

interface DebtorDetailsProps {
  debtor: Debtor
  onClose: () => void
}

export function DebtorDetails({ debtor, onClose }: DebtorDetailsProps) {
  const handleAction = (action: string) => {
    toast.success(`Ação "${action}" iniciada para ${debtor.name}`)
  }

  return (
    <div className="w-[480px] bg-white border-l border-border h-full flex flex-col shadow-xl slide-in-from-right z-20 shrink-0">
      <div className="p-4 border-b flex justify-between items-start bg-slate-50/50">
        <div>
          <h2 className="text-lg font-bold leading-tight">{debtor.name}</h2>
          <p className="text-sm text-muted-foreground font-mono mt-1">{debtor.document}</p>
        </div>
        <button
          onClick={onClose}
          className="p-2 hover:bg-slate-200 rounded-full transition-colors text-muted-foreground"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <ScrollArea className="flex-1 p-4 scrollbar-thin">
        <div className="grid grid-cols-3 gap-2 mb-8">
          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5"
            onClick={() => handleAction('Ligar')}
          >
            <Phone className="w-4 h-4" /> Ligar
          </Button>
          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5"
            onClick={() => handleAction('WhatsApp')}
          >
            <Smartphone className="w-4 h-4" /> WhatsApp
          </Button>
          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5"
            onClick={() => handleAction('Enviar SMS')}
          >
            <MessageSquare className="w-4 h-4" /> Enviar SMS
          </Button>

          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
            onClick={() => handleAction('Fazer acordo')}
          >
            <Handshake className="w-4 h-4" /> Fazer acordo
          </Button>
          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
            onClick={() => handleAction('Confirmar pgto')}
          >
            <CheckCircle2 className="w-4 h-4" /> Confirmar pgto
          </Button>
          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5 border-emerald-200 text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800"
            onClick={() => handleAction('Promessa pgto')}
          >
            <CalendarHeart className="w-4 h-4" /> Promessa pgto
          </Button>

          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5"
            onClick={() => handleAction('Marcadores')}
          >
            <Tags className="w-4 h-4" /> Marcadores
          </Button>
          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5"
            onClick={() => handleAction('Mover títulos')}
          >
            <FileOutput className="w-4 h-4" /> Mover títulos
          </Button>
          <Button variant="outline" disabled className="text-xs h-auto py-2.5 flex-col gap-1.5">
            <FileDigit className="w-4 h-4" /> Gerar boletos
          </Button>

          <Button variant="outline" disabled className="text-xs h-auto py-2.5 flex-col gap-1.5">
            <Ban className="w-4 h-4" /> Negativar
          </Button>
          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5 border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700"
            onClick={() => handleAction('Protestar')}
          >
            <AlertOctagon className="w-4 h-4" /> Protestar
          </Button>
          <Button
            variant="outline"
            className="text-xs h-auto py-2.5 flex-col gap-1.5 border-primary/30 text-primary hover:bg-primary/5 hover:text-primary"
            onClick={() => handleAction('Adicionar evento')}
          >
            <CalendarPlus className="w-4 h-4" /> Adicionar evento
          </Button>
        </div>

        <div className="space-y-6">
          <section>
            <div className="flex items-center justify-between mb-4 border-b pb-2">
              <h3 className="font-semibold text-sm">Dados cadastrais</h3>
              {debtor.isIdealProfile && (
                <Badge
                  variant="outline"
                  className="border-emerald-500 text-emerald-600 gap-1 bg-emerald-50"
                >
                  <Smile className="w-3 h-3" /> PERFIL IDEAL
                </Badge>
              )}
            </div>
            <div className="space-y-3 text-sm">
              <div className="grid grid-cols-3">
                <span className="text-muted-foreground">Nome:</span>
                <span className="col-span-2 font-medium">{debtor.name}</span>
              </div>
              <div className="grid grid-cols-3">
                <span className="text-muted-foreground">CPF:</span>
                <span className="col-span-2 font-mono">{debtor.document}</span>
              </div>
            </div>
            <div className="flex gap-2 mt-4">
              <Button variant="ghost" size="sm" className="flex-1 border text-xs">
                Editar nome
              </Button>
              <Button size="sm" className="flex-1 bg-primary hover:bg-primary/90 text-xs">
                Atualize agora os dados
              </Button>
            </div>
          </section>

          <section>
            <div className="flex items-center justify-between mb-4 border-b pb-2">
              <h3 className="font-semibold text-sm">Dados de contato</h3>
            </div>
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">Nenhum telefone registrado.</p>
              <Button variant="outline" size="sm" className="w-full text-xs border-dashed">
                + Adicionar Telefone
              </Button>
            </div>
          </section>
        </div>
      </ScrollArea>
    </div>
  )
}
