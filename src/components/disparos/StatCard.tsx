import { cn } from '@/lib/utils'

interface StatCardProps {
  label: string
  value: number
  icon: React.ReactNode
  iconColor?: string
}

export function StatCard({ label, value, icon, iconColor }: StatCardProps) {
  return (
    <div className="bg-white p-4 rounded-lg border border-border shadow-sm flex flex-col">
      <span
        className={cn(
          'text-xs uppercase font-semibold flex items-center gap-1',
          iconColor || 'text-muted-foreground',
        )}
      >
        {icon}
        {label}
      </span>
      <span className="text-lg font-bold text-slate-800 mt-1">{value}</span>
    </div>
  )
}
