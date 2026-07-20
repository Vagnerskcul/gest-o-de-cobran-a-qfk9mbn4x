import {
  Loader2,
  Send,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Eye,
  PhoneOff,
  MailX,
} from 'lucide-react'

interface DisparosStats {
  total: number
  processando: number
  enviado: number
  entregue: number
  lido: number
  erro: number
  invalido: number
  sem_telefone: number
  sem_email: number
}

interface DisparosSummaryCardsProps {
  stats: DisparosStats
}

export function DisparosSummaryCards({ stats }: DisparosSummaryCardsProps) {
  const cards = [
    { label: 'Total', value: stats.total, icon: Send, color: 'text-slate-700' },
    {
      label: 'Processando',
      value: stats.processando,
      icon: Loader2,
      color: 'text-blue-600',
      spin: true,
    },
    { label: 'Enviados', value: stats.enviado, icon: Send, color: 'text-cyan-600' },
    { label: 'Entregues', value: stats.entregue, icon: CheckCircle2, color: 'text-emerald-600' },
    { label: 'Lidos', value: stats.lido, icon: Eye, color: 'text-violet-600' },
    { label: 'Erros', value: stats.erro, icon: XCircle, color: 'text-destructive' },
    { label: 'Inválidos', value: stats.invalido, icon: AlertCircle, color: 'text-amber-600' },
    { label: 'Sem Telefone', value: stats.sem_telefone, icon: PhoneOff, color: 'text-slate-500' },
    { label: 'Sem Email', value: stats.sem_email, icon: MailX, color: 'text-slate-500' },
  ]

  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 xl:grid-cols-9 gap-3 shrink-0 w-full">
      {cards.map((card) => (
        <div
          key={card.label}
          className="bg-white p-3 rounded-lg border border-border shadow-sm flex flex-col"
        >
          <span
            className={`text-[11px] uppercase font-semibold flex items-center gap-1 ${card.color}`}
          >
            <card.icon className={`w-3.5 h-3.5 ${card.spin ? 'animate-spin' : ''}`} />
            {card.label}
          </span>
          <span className="text-xl font-bold text-slate-800 mt-1">{card.value}</span>
        </div>
      ))}
    </div>
  )
}
