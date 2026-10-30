import { createContext, useContext, useEffect, useState, ReactNode } from 'react'
import { User, Session } from '@supabase/supabase-js'
import { supabase } from '@/lib/supabase/client'

export interface PerfilUsuario {
  id: string
  nome: string
  email: string | null
  cpf: string | null
  role: string
  ativo: boolean | null
}

interface AuthContextType {
  user: User | null
  session: Session | null
  perfil: PerfilUsuario | null
  role: string
  isAdmin: boolean
  isGerente: boolean
  isOperador: boolean
  canManageWallets: boolean
  canAccessConfig: boolean
  signUp: (email: string, password: string) => Promise<{ error: any }>
  signIn: (email: string, password: string) => Promise<{ error: any }>
  signOut: () => Promise<{ error: any }>
  refreshPerfil: () => Promise<void>
  loading: boolean
}

const AuthContext = createContext<AuthContextType | undefined>(undefined)

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [perfil, setPerfil] = useState<PerfilUsuario | null>(null)
  const [loading, setLoading] = useState(true)

  const carregarPerfil = async (userId: string) => {
    try {
      const { data, error } = await supabase
        .from('perfis')
        .select('id, nome, email, cpf, role, ativo')
        .eq('id', userId)
        .maybeSingle()

      if (!error && data) {
        setPerfil(data as PerfilUsuario)
      } else {
        setPerfil(null)
      }
    } catch {
      setPerfil(null)
    }
  }

  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      // Sincrono dentro do callback conforme instrucao Supabase
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        // Chamada assincrona desacoplada
        carregarPerfil(session.user.id).finally(() => setLoading(false))
      } else {
        setPerfil(null)
        setLoading(false)
      }
    })

    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session)
      setUser(session?.user ?? null)
      if (session?.user) {
        carregarPerfil(session.user.id).finally(() => setLoading(false))
      } else {
        setPerfil(null)
        setLoading(false)
      }
    })
    return () => subscription.unsubscribe()
  }, [])

  const signUp = async (email: string, password: string) => {
    const { error } = await supabase.auth.signUp({
      email,
      password,
      options: { emailRedirectTo: `${window.location.origin}/` },
    })
    return { error }
  }

  const signIn = async (email: string, password: string) => {
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    return { error }
  }

  const signOut = async () => {
    const { error } = await supabase.auth.signOut()
    return { error }
  }

  const role = perfil?.role || 'Operador'
  const isAdmin = role === 'Administrador' || role === 'Gestor'
  const isGerente = role === 'Gerente'
  const isOperador = role === 'Operador'
  const canManageWallets = isAdmin || isGerente
  const canAccessConfig = isAdmin

  const refreshPerfil = async () => {
    if (user?.id) {
      await carregarPerfil(user.id)
    }
  }

  return (
    <AuthContext.Provider
      value={{
        user,
        session,
        perfil,
        role,
        isAdmin,
        isGerente,
        isOperador,
        canManageWallets,
        canAccessConfig,
        signUp,
        signIn,
        signOut,
        refreshPerfil,
        loading,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
