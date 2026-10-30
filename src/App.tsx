import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { Toaster } from '@/components/ui/toaster'
import { Toaster as Sonner } from '@/components/ui/sonner'
import { TooltipProvider } from '@/components/ui/tooltip'
import Wallets from './pages/Wallets'
import WalletDetails from './pages/WalletDetails'

import Disparos from './pages/Disparos'
import Configuracoes from './pages/Configuracoes'
import EmailTemplates from './pages/EmailTemplates'
import WhatsAppTemplates from './pages/WhatsAppTemplates'
import SmsTemplates from './pages/SmsTemplates'
import ReguaCobranca from './pages/ReguaCobranca'
import Parcelamentos from './pages/Parcelamentos'
import Campanhas from './pages/Campanhas'
import Reports from './pages/Reports'
import NotFound from './pages/NotFound'
import Layout from './components/Layout'
import { AuthProvider, useAuth } from '@/hooks/use-auth'
import { Login } from '@/components/Login'
import { ThemeProvider } from '@/components/ThemeProvider'
import CarteiraDebitos from './pages/CarteiraDebitos'

const AppRoutes = () => {
  const { user, loading, canAccessConfig } = useAuth()

  if (loading) return null

  if (!user) {
    return <Login />
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<Navigate to="/pesquisar-debitos" replace />} />
        <Route path="/pesquisar-debitos" element={<CarteiraDebitos />} />
        <Route path="/carteira-debitos" element={<Navigate to="/pesquisar-debitos" replace />} />
        <Route path="/wallets" element={<Wallets />} />
        <Route path="/wallets/:id" element={<WalletDetails />} />
        <Route path="/disparos" element={<Disparos />} />
        <Route path="/higienizacao" element={<Navigate to="/wallets" replace />} />
        <Route path="/enriquecimento" element={<Navigate to="/wallets" replace />} />
        <Route
          path="/configuracoes"
          element={canAccessConfig ? <Configuracoes /> : <Navigate to="/wallets" replace />}
        />
        <Route path="/templates/email" element={<EmailTemplates />} />
        <Route path="/templates/whatsapp" element={<WhatsAppTemplates />} />
        <Route path="/templates/sms" element={<SmsTemplates />} />
        <Route path="/regua" element={<ReguaCobranca />} />
        <Route path="/campanhas" element={<Campanhas />} />
        <Route path="/parcelamentos" element={<Parcelamentos />} />
        <Route path="/relatorios" element={<Reports />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}

const App = () => (
  <ThemeProvider defaultTheme="system" defaultColor="purple">
    <AuthProvider>
      <BrowserRouter>
        <TooltipProvider>
          <Toaster />
          <Sonner position="bottom-right" />
          <AppRoutes />
        </TooltipProvider>
      </BrowserRouter>
    </AuthProvider>
  </ThemeProvider>
)

export default App
