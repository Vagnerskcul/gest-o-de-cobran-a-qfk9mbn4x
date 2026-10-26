import { Outlet, Link, useLocation } from 'react-router-dom'
import {
  Wallet,
  Send,
  Settings,
  LogOut,
  Menu,
  Paintbrush,
  WandSparkles,
  FileSpreadsheet,
  Megaphone,
  Search,
} from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTrigger, SheetTitle } from '@/components/ui/sheet'
import { cn } from '@/lib/utils'

const navItems = [
  { path: '/pesquisar-debitos', label: 'Pesquisar débitos', icon: Search },
  { path: '/wallets', label: 'Carteiras', icon: Wallet },
  { path: '/campanhas', label: 'Campanhas', icon: Megaphone },
  { path: '/higienizacao', label: 'Higienização', icon: Paintbrush },
  { path: '/enriquecimento', label: 'Enriquecimento', icon: WandSparkles },
  { path: '/disparos', label: 'Disparos (Carteiras)', icon: Send },
  { path: '/parcelamentos', label: 'Parcelamentos', icon: FileSpreadsheet },
  { path: '/configuracoes', label: 'Configurações', icon: Settings },
]

export default function Layout() {
  const { signOut } = useAuth()
  const location = useLocation()

  const NavLinks = () => (
    <>
      {navItems.map((item) => {
        const isActive =
          location.pathname === item.path ||
          (item.path === '/pesquisar-debitos' &&
            (location.pathname.startsWith('/pesquisar-debitos') ||
              location.pathname.startsWith('/carteira-debitos'))) ||
          (item.path !== '/' &&
            item.path !== '/pesquisar-debitos' &&
            location.pathname.startsWith(item.path))
        return (
          <Link
            key={item.path}
            to={item.path}
            className={cn(
              'flex items-center space-x-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
              isActive
                ? 'bg-primary/10 text-primary'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900',
            )}
          >
            <item.icon className={cn('w-5 h-5', isActive ? 'text-primary' : 'text-slate-500')} />
            <span>{item.label}</span>
          </Link>
        )
      })}
    </>
  )

  return (
    <div className="flex h-screen bg-[#F9FAFB] w-full overflow-hidden">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex w-64 bg-white border-r border-border flex-col z-10">
        <div className="p-6 border-b border-border flex items-center space-x-3 shrink-0">
          <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
            <Wallet className="w-5 h-5 text-primary-foreground" />
          </div>
          <span className="font-bold text-lg text-slate-900">Cobrança</span>
        </div>
        <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
          <NavLinks />
        </nav>
        <div className="p-4 border-t border-border shrink-0">
          <Button
            variant="ghost"
            onClick={signOut}
            className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50"
          >
            <LogOut className="w-4 h-4 mr-2" /> Sair
          </Button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col min-w-0 bg-[#F9FAFB]">
        {/* Mobile Header */}
        <header className="md:hidden bg-white border-b border-border p-4 flex items-center justify-between shrink-0 z-10 shadow-sm">
          <div className="flex items-center space-x-3">
            <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
              <Wallet className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-bold text-lg">Cobrança</span>
          </div>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon">
                <Menu className="w-6 h-6" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="w-64 p-0 flex flex-col">
              <SheetTitle className="sr-only">Menu de Navegação</SheetTitle>
              <div className="p-6 border-b border-border flex items-center space-x-3 shrink-0">
                <div className="w-8 h-8 bg-primary rounded-lg flex items-center justify-center">
                  <Wallet className="w-5 h-5 text-primary-foreground" />
                </div>
                <span className="font-bold text-lg text-slate-900">Cobrança</span>
              </div>
              <nav className="flex-1 p-4 space-y-1 overflow-y-auto">
                <NavLinks />
              </nav>
              <div className="p-4 border-t border-border shrink-0">
                <Button
                  variant="ghost"
                  onClick={signOut}
                  className="w-full justify-start text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  <LogOut className="w-4 h-4 mr-2" /> Sair
                </Button>
              </div>
            </SheetContent>
          </Sheet>
        </header>

        {/* Content Area (Full Width) */}
        <div className="flex-1 overflow-auto w-full relative">
          <Outlet />
        </div>
      </main>
    </div>
  )
}
