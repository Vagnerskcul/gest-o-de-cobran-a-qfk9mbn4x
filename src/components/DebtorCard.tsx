import { Phone, MessageSquare, Calendar, EyeOff, Smile, Tag } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { cn } from '@/lib/utils'
import { Debtor, formatCurrency } from '@/lib/mock'

interface DebtorCardProps {
  debtor: Debtor
  isSelected: boolean
  onClick: () => void
}

export function DebtorCard({ debtor, isSelected, onClick }: DebtorCardProps) {
  return (
    <div
      onClick={onClick}
      className={cn(
        'bg-white border rounded-lg p-5 cursor-pointer transition-all hover:shadow-md relative group',
        isSelected
          ? 'border-primary ring-1 ring-primary shadow-sm'
          : 'border-border hover:border-primary/50',
      )}
    >
      <div className="flex justify-between items-start mb-4">
        <div className="flex items-start gap-3">
          <div onClick={(e) => e.stopPropagation()} className="pt-1">
            <Checkbox id={`check-${debtor.id}`} />
          </div>
          <div>
            <h3 className="font-semibold text-foreground">{debtor.name}</h3>
            <p className="text-sm text-muted-foreground font-mono mt-0.5">{debtor.document}</p>
          </div>
        </div>
        {debtor.isIdealProfile && (
          <Badge
            variant="outline"
            className="border-emerald-500 text-emerald-600 gap-1.5 bg-emerald-50 shrink-0"
          >
            <Smile className="w-3.5 h-3.5" />
            PERFIL IDEAL
          </Badge>
        )}
      </div>

      <div className="grid grid-cols-3 gap-4 mb-4 text-sm">
        <div>
          <p className="text-muted-foreground mb-1">Total em aberto</p>
          <p className="font-semibold text-foreground">{formatCurrency(debtor.totalOpen)}</p>
        </div>
        <div>
          <p className="text-muted-foreground mb-1">Total vencido</p>
          <p className="font-semibold text-destructive">{formatCurrency(debtor.totalOverdue)}</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            Original: {formatCurrency(debtor.originalAmount)}
          </p>
        </div>
        <div>
          <p className="text-foreground">{debtor.installments} parcelas</p>
          <p className="text-muted-foreground mt-1">
            Parcela mais vencida: {debtor.maxOverdueDays} dias
          </p>
        </div>
      </div>

      <div className="flex items-center justify-between mt-6 pt-4 border-t border-border/50">
        <div className="flex gap-2">
          {debtor.tags.map((tag) => (
            <Badge
              key={tag}
              variant="secondary"
              className="bg-pink-100 text-pink-700 hover:bg-pink-100 gap-1 rounded-sm text-xs font-normal"
            >
              {tag} <span className="text-[10px] opacity-50 ml-1">×</span>
            </Badge>
          ))}
        </div>

        <div className="flex items-center gap-4 text-muted-foreground">
          <button className="hover:text-primary transition-colors p-1" title="Ligar">
            <Phone className="w-4 h-4" />
          </button>
          <button className="hover:text-primary transition-colors p-1" title="Mensagem">
            <MessageSquare className="w-4 h-4" />
          </button>
          <button className="hover:text-primary transition-colors p-1" title="Agendar">
            <Calendar className="w-4 h-4" />
          </button>
          <button className="hover:text-primary transition-colors p-1" title="Ocultar">
            <EyeOff className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  )
}
