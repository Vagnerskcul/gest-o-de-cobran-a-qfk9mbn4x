import { Grid3x3, Megaphone, HelpCircle, Bell } from 'lucide-react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'

export function TopNav() {
  return (
    <header className="h-14 bg-primary text-primary-foreground flex items-center justify-between px-4 shrink-0 z-20 relative shadow-sm">
      <div className="flex items-center gap-3">
        {/* Logo Mock */}
        <div className="w-8 h-8 bg-white rounded-full flex items-center justify-center text-primary font-bold shadow-sm">
          A
        </div>
        <h1 className="font-semibold tracking-wide hidden sm:block">
          ASSERTIVA <span className="opacity-90 font-medium">GESTÃO DE COBRANÇA</span>
        </h1>
      </div>

      <div className="flex items-center gap-4">
        <button className="hover:bg-primary-foreground/10 p-2 rounded-full transition-colors">
          <Grid3x3 className="w-5 h-5" />
        </button>
        <button className="hover:bg-primary-foreground/10 p-2 rounded-full transition-colors">
          <Megaphone className="w-5 h-5" />
        </button>
        <button className="hover:bg-primary-foreground/10 p-2 rounded-full transition-colors">
          <HelpCircle className="w-5 h-5" />
        </button>
        <button className="relative hover:bg-primary-foreground/10 p-2 rounded-full transition-colors">
          <Bell className="w-5 h-5" />
          <span className="absolute top-1 right-1 w-4 h-4 bg-destructive text-[10px] font-bold flex items-center justify-center rounded-full border border-primary">
            7
          </span>
        </button>
        <div className="w-px h-6 bg-primary-foreground/20 mx-1" />
        <Avatar className="w-8 h-8 border border-primary-foreground/20 cursor-pointer">
          <AvatarFallback className="bg-emerald-600 text-white text-xs font-medium">
            VO
          </AvatarFallback>
        </Avatar>
      </div>
    </header>
  )
}
