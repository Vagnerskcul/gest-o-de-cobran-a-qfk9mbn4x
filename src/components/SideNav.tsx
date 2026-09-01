import { Link, useLocation } from 'react-router-dom'
import {
  ChevronUp,
  ChevronLeft,
  LayoutDashboard,
  Users,
  MessageSquare,
  ListTodo,
  Settings,
  UserCircle,
  Wand2,
  Database,
  BarChart3,
  Megaphone,
} from 'lucide-react'
import { cn } from '@/lib/utils'

export function SideNav() {
  const location = useLocation()

  const topNavItems = [
    {
      icon: LayoutDashboard,
      path: '/',
      label: 'Débitos a cobrar',
      isActive: location.pathname === '/',
    },
    {
      icon: Users,
      path: '/wallets',
      label: 'Carteiras',
      isActive: location.pathname.startsWith('/wallets'),
    },
    {
      icon: Megaphone,
      path: '/campanhas',
      label: 'Campanhas',
      isActive: location.pathname.startsWith('/campanhas'),
    },
    {
      icon: Wand2,
      path: '/higienizacao',
      label: 'Higienização',
      isActive: location.pathname === '/higienizacao',
    },
    {
      icon: Database,
      path: '/enriquecimento',
      label: 'Enriquecimento',
      isActive: location.pathname === '/enriquecimento',
    },
    { icon: MessageSquare, path: '/messages', label: 'Mensagens' },
    { icon: ListTodo, path: '/tasks', label: 'Tarefas' },
    {
      icon: BarChart3,
      path: '/relatorios',
      label: 'Relatórios',
      isActive: location.pathname === '/relatorios',
    },
  ]

  return (
    <aside className="w-14 bg-white border-r border-border flex flex-col items-center py-4 gap-4 shrink-0 z-10">
      <button className="p-2 text-muted-foreground hover:bg-muted rounded-md mb-2">
        <ChevronUp className="w-5 h-5" />
      </button>

      <div className="flex flex-col gap-2 w-full px-2 h-full">
        <button className="p-2 text-white bg-primary rounded-full hover:bg-primary/90 transition-colors mx-auto shadow-sm mb-2">
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex flex-col gap-2">
          {topNavItems.map((item, i) => {
            const Icon = item.icon
            const isActive = item.isActive

            return (
              <Link
                key={i}
                to={item.path}
                title={item.label}
                className={cn(
                  'p-2.5 flex items-center justify-center rounded-md transition-colors relative group',
                  isActive
                    ? 'text-primary bg-primary/10'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <Icon className="w-5 h-5" />
                {isActive && (
                  <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-primary rounded-r-full" />
                )}
              </Link>
            )
          })}
        </div>

        <div className="mt-auto flex flex-col gap-2 border-t pt-4 w-full">
          <div className="text-[10px] text-muted-foreground font-semibold uppercase text-center mb-1 w-full">
            Sistema
          </div>
          <Link
            to="/configuracoes"
            title="Configurações"
            className={cn(
              'p-2.5 flex items-center justify-center rounded-md transition-colors relative group',
              location.pathname.startsWith('/configuracoes')
                ? 'text-primary bg-primary/10'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Settings className="w-5 h-5" />
            {location.pathname.startsWith('/configuracoes') && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-primary rounded-r-full" />
            )}
          </Link>
          <Link
            to="/ingestion"
            title="Ingestão de Dados"
            className={cn(
              'p-2.5 flex items-center justify-center rounded-md transition-colors relative group',
              location.pathname === '/ingestion'
                ? 'text-primary bg-primary/10'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <Database className="w-5 h-5" />
            {location.pathname === '/ingestion' && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-primary rounded-r-full" />
            )}
          </Link>
          <Link
            to="/profile"
            title="Perfil"
            className={cn(
              'p-2.5 flex items-center justify-center rounded-md transition-colors relative group mt-2',
              location.pathname === '/profile'
                ? 'text-primary bg-primary/10'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground',
            )}
          >
            <UserCircle className="w-5 h-5" />
            {location.pathname === '/profile' && (
              <span className="absolute left-0 top-1/2 -translate-y-1/2 w-1 h-6 bg-primary rounded-r-full" />
            )}
          </Link>
        </div>
      </div>
    </aside>
  )
}
