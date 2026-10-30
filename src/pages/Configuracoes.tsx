import { useEffect, useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import {
  Card,
  CardHeader,
  CardTitle,
  CardDescription,
  CardContent,
  CardFooter,
} from '@/components/ui/card'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Loader2,
  Save,
  Server,
  Shield,
  MessageSquare,
  Palette,
  Mail,
  Smartphone,
  Users,
  UserPlus,
  Send,
  CheckCircle2,
  AlertCircle,
  Edit,
  Key,
} from 'lucide-react'
import { testSmtpConnection } from '@/services/campanhas'
import { toast } from 'sonner'
import { Link } from 'react-router-dom'
import { useTheme } from '@/components/ThemeProvider'
import { cn } from '@/lib/utils'

export default function Configuracoes() {
  const [activeTab, setActiveTab] = useState<'servidores' | 'modelos' | 'aparencia' | 'usuarios'>(
    'servidores',
  )

  return (
    <div className="flex flex-col md:flex-row h-full bg-[#F9FAFB] w-full overflow-hidden">
      <div className="w-full md:w-64 border-b md:border-r border-border bg-white flex flex-col py-6 px-4 space-y-1 overflow-auto shrink-0">
        <div className="mb-6 px-2">
          <h2 className="text-xl font-bold tracking-tight text-foreground">Configurações</h2>
          <p className="text-sm text-muted-foreground mt-1">Gerencie seu sistema</p>
        </div>

        <div className="space-y-1 flex flex-row md:flex-col overflow-x-auto pb-2 md:pb-0">
          <Button
            variant={activeTab === 'servidores' ? 'secondary' : 'ghost'}
            className={cn(
              'whitespace-nowrap md:w-full justify-start',
              activeTab === 'servidores' && 'bg-secondary/50 font-semibold',
            )}
            onClick={() => setActiveTab('servidores')}
          >
            <Server className="w-4 h-4 mr-2" /> Servidores (SMTP/SMS)
          </Button>
          <Button
            variant={activeTab === 'modelos' ? 'secondary' : 'ghost'}
            className={cn(
              'whitespace-nowrap md:w-full justify-start',
              activeTab === 'modelos' && 'bg-secondary/50 font-semibold',
            )}
            onClick={() => setActiveTab('modelos')}
          >
            <MessageSquare className="w-4 h-4 mr-2" /> Modelos de Mensagem
          </Button>
          <Button
            variant={activeTab === 'aparencia' ? 'secondary' : 'ghost'}
            className={cn(
              'whitespace-nowrap md:w-full justify-start',
              activeTab === 'aparencia' && 'bg-secondary/50 font-semibold',
            )}
            onClick={() => setActiveTab('aparencia')}
          >
            <Palette className="w-4 h-4 mr-2" /> Aparência e Temas
          </Button>
          <Button
            variant={activeTab === 'usuarios' ? 'secondary' : 'ghost'}
            className={cn(
              'whitespace-nowrap md:w-full justify-start',
              activeTab === 'usuarios' && 'bg-secondary/50 font-semibold',
            )}
            onClick={() => setActiveTab('usuarios')}
          >
            <Users className="w-4 h-4 mr-2" /> Usuários
          </Button>
        </div>
      </div>

      <div className="flex-1 overflow-auto p-4 md:p-6 bg-slate-50 dark:bg-transparent">
        {activeTab === 'servidores' && <ServidoresTab />}
        {activeTab === 'modelos' && <ModelosTab />}
        {activeTab === 'aparencia' && <AparenciaTab />}
        {activeTab === 'usuarios' && <UsuariosTab />}
      </div>
    </div>
  )
}

function UsuariosTab() {
  const [users, setUsers] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)

  // Novo usuário
  const [formData, setFormData] = useState({
    nome: '',
    cpf: '',
    email: '',
    senha: '',
    role: 'Operador',
  })

  // Edição de usuário existente
  const [editingUser, setEditingUser] = useState<any | null>(null)
  const [editFormData, setEditFormData] = useState({
    nome: '',
    role: 'Operador',
    ativo: true,
  })
  const [savingEdit, setSavingEdit] = useState(false)

  // Reset de senha
  const [resetUser, setResetUser] = useState<any | null>(null)
  const [newPassword, setNewPassword] = useState('')
  const [savingPassword, setSavingPassword] = useState(false)

  useEffect(() => {
    loadUsers()
  }, [])

  const loadUsers = async () => {
    setLoading(true)
    const { data } = await supabase
      .from('perfis')
      .select('*')
      .order('created_at', { ascending: false })
    if (data) setUsers(data)
    setLoading(false)
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)

    if (formData.senha.length < 6) {
      toast.error('A senha deve ter no mínimo 6 caracteres')
      setSaving(false)
      return
    }

    const { data, error } = await supabase.rpc('create_user_by_admin', {
      p_email: formData.email,
      p_password: formData.senha,
      p_nome: formData.nome,
      p_cpf: formData.cpf,
      p_role: formData.role === 'Gestor' ? 'Administrador' : formData.role,
    })

    const res = data as any
    if (error || (res && !res.success)) {
      toast.error('Erro ao criar usuário', { description: error?.message || res?.error })
    } else {
      toast.success('Usuário criado com sucesso!')
      setFormData({ nome: '', cpf: '', email: '', senha: '', role: 'Operador' })
      loadUsers()
    }
    setSaving(false)
  }

  const openEditModal = (u: any) => {
    setEditingUser(u)
    setEditFormData({
      nome: u.nome || '',
      role: u.role === 'Gestor' ? 'Administrador' : u.role || 'Operador',
      ativo: u.ativo !== false,
    })
  }

  const handleSaveEdit = async () => {
    if (!editingUser) return
    setSavingEdit(true)
    try {
      const { data, error } = await supabase.rpc('update_user_by_admin', {
        p_user_id: editingUser.id,
        p_nome: editFormData.nome,
        p_role: editFormData.role,
        p_ativo: editFormData.ativo,
      })

      if (error) {
        toast.error('Erro ao atualizar usuário: ' + error.message)
      } else {
        toast.success('Usuário atualizado com sucesso!')
        setEditingUser(null)
        loadUsers()
      }
    } catch (e: any) {
      toast.error('Erro inesperado: ' + e.message)
    } finally {
      setSavingEdit(false)
    }
  }

  const handleResetPassword = async () => {
    if (!resetUser) return
    if (!newPassword || newPassword.trim().length < 6) {
      toast.error('A nova senha deve ter no mínimo 6 caracteres.')
      return
    }
    setSavingPassword(true)
    try {
      const { data, error } = await supabase.rpc('reset_user_password_by_admin', {
        p_user_id: resetUser.id,
        p_new_password: newPassword.trim(),
      })

      if (error) {
        toast.error('Erro ao redefinir senha: ' + error.message)
      } else {
        const res = data as any
        if (res && res.sucesso === false) {
          toast.error('Erro ao redefinir senha: ' + (res.mensagem || 'Falha na operação.'))
        } else {
          toast.success('Senha atualizada com sucesso!')
          setResetUser(null)
          setNewPassword('')
        }
      }
    } catch (e: any) {
      toast.error('Erro inesperado: ' + e.message)
    } finally {
      setSavingPassword(false)
    }
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h3 className="text-lg font-medium">Gestão de Usuários</h3>
        <p className="text-sm text-muted-foreground">
          Cadastre, edite e gerencie o acesso e senhas da sua equipe.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-primary" />
            Novo Usuário
          </CardTitle>
        </CardHeader>
        <form onSubmit={handleSave}>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Nome Completo</Label>
                <Input
                  required
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>CPF</Label>
                <Input
                  required
                  value={formData.cpf}
                  onChange={(e) => setFormData({ ...formData, cpf: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>E-mail (Login)</Label>
                <Input
                  type="email"
                  required
                  value={formData.email}
                  onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Senha Inicial</Label>
                <Input
                  type="password"
                  required
                  value={formData.senha}
                  onChange={(e) => setFormData({ ...formData, senha: e.target.value })}
                />
              </div>
              <div className="space-y-2 md:col-span-2">
                <Label>Atribuição (Perfil)</Label>
                <Select
                  value={formData.role}
                  onValueChange={(v) => setFormData({ ...formData, role: v })}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Administrador">Administrador (Acesso Total)</SelectItem>
                    <SelectItem value="Gerente">Gerente (Gestão de Carteiras)</SelectItem>
                    <SelectItem value="Operador">Operador de Carteira</SelectItem>
                    <SelectItem value="Visualizador">Visualizador (Somente Leitura)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-end border-t border-border bg-slate-50/50 p-4">
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Salvar Usuário
            </Button>
          </CardFooter>
        </form>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Users className="w-5 h-5 text-primary" />
            Usuários Cadastrados
          </CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          <Table>
            <TableHeader className="bg-slate-50">
              <TableRow>
                <TableHead>Nome</TableHead>
                <TableHead>E-mail / Login</TableHead>
                <TableHead>CPF</TableHead>
                <TableHead>Perfil</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Criado em</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.nome}</TableCell>
                  <TableCell>{u.email}</TableCell>
                  <TableCell>{u.cpf || 'N/I'}</TableCell>
                  <TableCell>
                    <span
                      className={cn(
                        'px-2 py-1 text-xs font-medium rounded-full',
                        u.role === 'Gestor' || u.role === 'Administrador'
                          ? 'bg-purple-100 text-purple-800'
                          : u.role === 'Gerente'
                            ? 'bg-blue-100 text-blue-800 font-semibold'
                            : 'bg-slate-100 text-slate-700',
                      )}
                    >
                      {u.role}
                    </span>
                  </TableCell>
                  <TableCell>
                    {u.ativo === false ? (
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-red-100 text-red-700">
                        Inativo
                      </span>
                    ) : (
                      <span className="px-2 py-0.5 text-xs font-medium rounded-full bg-emerald-100 text-emerald-700">
                        Ativo
                      </span>
                    )}
                  </TableCell>
                  <TableCell className="text-muted-foreground text-sm">
                    {new Date(u.created_at).toLocaleDateString('pt-BR')}
                  </TableCell>
                  <TableCell className="text-right whitespace-nowrap space-x-1">
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs bg-white"
                      onClick={() => openEditModal(u)}
                      title="Editar usuário (nome, perfil, status)"
                    >
                      <Edit className="w-3.5 h-3.5 mr-1" />
                      Editar
                    </Button>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-8 text-xs bg-white text-slate-600"
                      onClick={() => {
                        setResetUser(u)
                        setNewPassword('')
                      }}
                      title="Redefinir senha de acesso"
                    >
                      <Key className="w-3.5 h-3.5 mr-1" />
                      Senha
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      {/* DIALOG DE EDIÇÃO DO USUÁRIO */}
      <Dialog open={!!editingUser} onOpenChange={(o) => !o && setEditingUser(null)}>
        <DialogContent className="sm:max-w-[480px]">
          <DialogHeader>
            <DialogTitle>Editar Usuário</DialogTitle>
            <DialogDescription>
              {editingUser?.email} (CPF: {editingUser?.cpf || 'N/I'})
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-3">
            <div className="space-y-2">
              <Label>Nome Completo</Label>
              <Input
                value={editFormData.nome}
                onChange={(e) => setEditFormData({ ...editFormData, nome: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Perfil de Acesso</Label>
              <Select
                value={editFormData.role}
                onValueChange={(v) => setEditFormData({ ...editFormData, role: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Administrador">Administrador (Acesso Total)</SelectItem>
                  <SelectItem value="Gerente">Gerente (Gestão de Carteiras)</SelectItem>
                  <SelectItem value="Operador">Operador de Carteira</SelectItem>
                  <SelectItem value="Visualizador">Visualizador (Somente Leitura)</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2 pt-2 border-t">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-medium">Status do Usuário</Label>
                  <p className="text-xs text-muted-foreground">
                    Usuários inativos não conseguem realizar login no sistema.
                  </p>
                </div>
                <Switch
                  checked={editFormData.ativo}
                  onCheckedChange={(c) => setEditFormData({ ...editFormData, ativo: c })}
                />
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setEditingUser(null)}>
              Cancelar
            </Button>
            <Button onClick={handleSaveEdit} disabled={savingEdit || !editFormData.nome.trim()}>
              {savingEdit ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Salvar Alterações
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DIALOG DE RESET DE SENHA */}
      <Dialog open={!!resetUser} onOpenChange={(o) => !o && setResetUser(null)}>
        <DialogContent className="sm:max-w-[420px]">
          <DialogHeader>
            <DialogTitle>Redefinir Senha</DialogTitle>
            <DialogDescription>
              Defina uma nova senha para o usuário <strong>{resetUser?.nome}</strong> (
              {resetUser?.email}).
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3 py-3">
            <div className="space-y-2">
              <Label>Nova Senha</Label>
              <Input
                type="password"
                placeholder="Mínimo 6 caracteres"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setResetUser(null)}>
              Cancelar
            </Button>
            <Button
              onClick={handleResetPassword}
              disabled={savingPassword || newPassword.length < 6}
            >
              {savingPassword ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Atualizar Senha
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function ServidoresTab() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [testingSmtp, setTestingSmtp] = useState(false)
  const [testEmailDestination, setTestEmailDestination] = useState('')
  const [testResult, setTestResult] = useState<{
    status: 'success' | 'error'
    message: string
    detail?: string
  } | null>(null)

  const [formData, setFormData] = useState({
    host: '',
    port: 587,
    secure: true,
    user_email: '',
    password: '',
    from_name: '',
    from_email: '',
  })

  const [smsData, setSmsData] = useState({
    provedor: '',
    token: '',
    numero_origem: '',
  })

  const [savingSms, setSavingSms] = useState(false)

  useEffect(() => {
    loadConfig()
  }, [])

  const loadConfig = async () => {
    try {
      const { data: smtp } = await supabase.from('configuracoes_smtp').select('*').maybeSingle()
      if (smtp) {
        setFormData({
          host: smtp.host,
          port: smtp.port,
          secure: smtp.secure,
          user_email: smtp.user_email,
          password: smtp.password,
          from_name: smtp.from_name,
          from_email: smtp.from_email,
        })
        if (smtp.user_email) {
          setTestEmailDestination(smtp.user_email)
        }
      }

      const { data: sms } = await supabase.from('configuracoes_sms').select('*').maybeSingle()
      if (sms) {
        setSmsData({
          provedor: sms.provedor,
          token: sms.token,
          numero_origem: sms.numero_origem,
        })
      }
    } catch (err) {
      console.error('Error loading configs:', err)
    } finally {
      setLoading(false)
    }
  }

  const handleSaveSms = async (e: React.FormEvent) => {
    e.preventDefault()
    setSavingSms(true)
    try {
      const { data: existing } = await supabase.from('configuracoes_sms').select('id').maybeSingle()
      if (existing?.id) {
        await supabase.from('configuracoes_sms').update(smsData).eq('id', existing.id)
      } else {
        await supabase.from('configuracoes_sms').insert(smsData)
      }
      toast.success('Configurações de SMS salvas!')
    } catch (err: any) {
      toast.error('Erro ao salvar SMS', { description: err.message })
    } finally {
      setSavingSms(false)
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const { data: existing } = await supabase
        .from('configuracoes_smtp')
        .select('id')
        .maybeSingle()

      if (existing?.id) {
        await supabase.from('configuracoes_smtp').update(formData).eq('id', existing.id)
      } else {
        await supabase.from('configuracoes_smtp').insert(formData)
      }

      toast.success('Configurações salvas com sucesso!')
    } catch (err: any) {
      toast.error('Erro ao salvar configurações', { description: err.message })
    } finally {
      setSaving(false)
    }
  }

  const handleTestSmtp = async () => {
    if (!testEmailDestination || !testEmailDestination.includes('@')) {
      toast.error('Informe um endereço de e-mail de destino válido para o teste.')
      return
    }
    if (!formData.host || !formData.user_email) {
      toast.error('Preencha os campos de Servidor (Host) e Usuário antes de testar.')
      return
    }

    setTestingSmtp(true)
    setTestResult(null)

    try {
      const { data, error } = await testSmtpConnection({
        testDestination: testEmailDestination.trim(),
        smtpOverride: {
          host: formData.host.trim(),
          port: Number(formData.port) || 587,
          secure: formData.secure,
          user_email: formData.user_email.trim(),
          password: formData.password,
          from_name: formData.from_name,
          from_email: formData.from_email,
        },
      })

      if (error) {
        setTestResult({
          status: 'error',
          message: 'Falha ao executar o teste no servidor backend.',
          detail: error.message,
        })
        toast.error('Erro no teste SMTP', { description: error.message })
      } else if (data?.success) {
        setTestResult({
          status: 'success',
          message:
            data.message || `E-mail de teste enviado com sucesso para ${testEmailDestination}!`,
          detail: data.messageId ? `Message ID: ${data.messageId}` : undefined,
        })
        toast.success('Conexão e envio SMTP validados com sucesso!')
      } else {
        setTestResult({
          status: 'error',
          message: data?.error || 'Falha ao conectar ou enviar pelo servidor SMTP.',
          detail: data?.detail || undefined,
        })
        toast.error('Falha no envio SMTP', { description: data?.error })
      }
    } catch (err: any) {
      setTestResult({
        status: 'error',
        message: 'Erro inesperado ao tentar testar SMTP.',
        detail: err.message,
      })
      toast.error('Erro inesperado', { description: err.message })
    } finally {
      setTestingSmtp(false)
    }
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h3 className="text-lg font-medium">Servidores de Integração</h3>
        <p className="text-sm text-muted-foreground">
          Configure os gateways de envio de mensagens.
        </p>
      </div>

      <form onSubmit={handleSave}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-primary" />
              Servidor de E-mails (SMTP)
            </CardTitle>
            <CardDescription>
              Configure os dados do servidor SMTP para realizar o disparo automático de e-mails.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="host">Servidor (Host)</Label>
                <Input
                  id="host"
                  placeholder="smtp.exemplo.com.br"
                  value={formData.host}
                  onChange={(e) => setFormData({ ...formData, host: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="port">Porta</Label>
                <Input
                  id="port"
                  type="number"
                  placeholder="587"
                  value={formData.port}
                  onChange={(e) =>
                    setFormData({ ...formData, port: parseInt(e.target.value) || 587 })
                  }
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="user_email">Usuário de Autenticação</Label>
                <Input
                  id="user_email"
                  placeholder="contato@exemplo.com.br"
                  value={formData.user_email}
                  onChange={(e) => setFormData({ ...formData, user_email: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="password">Senha</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={formData.password}
                  onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="from_name">Nome do Remetente</Label>
                <Input
                  id="from_name"
                  placeholder="Prefeitura Municipal"
                  value={formData.from_name}
                  onChange={(e) => setFormData({ ...formData, from_name: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="from_email">E-mail do Remetente</Label>
                <Input
                  id="from_email"
                  type="email"
                  placeholder="nao-responda@exemplo.com.br"
                  value={formData.from_email}
                  onChange={(e) => setFormData({ ...formData, from_email: e.target.value })}
                  required
                />
              </div>
            </div>

            <div className="flex items-center space-x-3 p-4 bg-slate-50 dark:bg-slate-900/50 rounded-lg border border-border">
              <Switch
                id="secure"
                checked={formData.secure}
                onCheckedChange={(c) => setFormData({ ...formData, secure: c })}
              />
              <div className="space-y-0.5">
                <Label htmlFor="secure" className="flex items-center gap-1.5 cursor-pointer">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  Usar Conexão Segura Direta (SSL na porta 465)
                </Label>
                <p className="text-xs text-muted-foreground">
                  Ative para conexão SSL direta (geralmente porta 465). Para porta 587 (STARTTLS),
                  mantenha desativado.
                </p>
              </div>
            </div>

            {/* Seção de Teste de Conexão SMTP */}
            <div className="mt-6 pt-5 border-t border-dashed border-border space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <Label className="text-sm font-semibold flex items-center gap-1.5 text-slate-800 dark:text-slate-200">
                    <Send className="w-4 h-4 text-primary" />
                    Testar Conexão e Envio SMTP
                  </Label>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    Envie um e-mail de teste para validar se as credenciais e conexão estão
                    funcionando.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                <div className="sm:col-span-8">
                  <Input
                    type="email"
                    placeholder="Informe seu e-mail de teste (ex: seu-email@dominio.com)"
                    value={testEmailDestination}
                    onChange={(e) => setTestEmailDestination(e.target.value)}
                    className="bg-white"
                  />
                </div>
                <div className="sm:col-span-4">
                  <Button
                    type="button"
                    variant="outline"
                    className="w-full bg-white hover:bg-slate-100 border-primary/30 text-primary font-medium"
                    onClick={handleTestSmtp}
                    disabled={testingSmtp || saving}
                  >
                    {testingSmtp ? (
                      <>
                        <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                        Testando conexão...
                      </>
                    ) : (
                      <>
                        <Send className="w-4 h-4 mr-2" />
                        Testar Envio SMTP
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {testResult && (
                <div
                  className={cn(
                    'p-3 rounded-lg border text-xs flex items-start gap-2.5 mt-2 transition-all',
                    testResult.status === 'success'
                      ? 'bg-emerald-50/80 border-emerald-300 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
                      : 'bg-red-50/80 border-red-300 text-red-900 dark:bg-red-950/40 dark:border-red-800 dark:text-red-200',
                  )}
                >
                  {testResult.status === 'success' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" />
                  )}
                  <div className="flex-1 space-y-1">
                    <p className="font-semibold">{testResult.message}</p>
                    {testResult.detail && (
                      <p className="text-[11px] font-mono opacity-90 break-words">
                        {testResult.detail}
                      </p>
                    )}
                  </div>
                </div>
              )}
            </div>
          </CardContent>
          <CardFooter className="flex justify-end border-t border-border bg-slate-50/50 dark:bg-transparent p-4">
            <Button type="submit" disabled={saving}>
              {saving ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Salvar SMTP
            </Button>
          </CardFooter>
        </Card>
      </form>

      <form onSubmit={handleSaveSms}>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-primary" />
              Servidor de SMS
            </CardTitle>
            <CardDescription>
              Configure o provedor para realizar o disparo de mensagens curtas (SMS).
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <Label htmlFor="provedor">Provedor</Label>
                <Input
                  id="provedor"
                  placeholder="Ex: Twilio, Zenvia"
                  value={smsData.provedor}
                  onChange={(e) => setSmsData({ ...smsData, provedor: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="numero_origem">Número de Origem</Label>
                <Input
                  id="numero_origem"
                  placeholder="+5511999999999"
                  value={smsData.numero_origem}
                  onChange={(e) => setSmsData({ ...smsData, numero_origem: e.target.value })}
                  required
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="token">Token / API Key</Label>
                <Input
                  id="token"
                  type="password"
                  placeholder="••••••••"
                  value={smsData.token}
                  onChange={(e) => setSmsData({ ...smsData, token: e.target.value })}
                  required
                />
              </div>
            </div>
          </CardContent>
          <CardFooter className="flex justify-end border-t border-border bg-slate-50/50 dark:bg-transparent p-4">
            <Button type="submit" disabled={savingSms}>
              {savingSms ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Save className="w-4 h-4 mr-2" />
              )}
              Salvar SMS
            </Button>
          </CardFooter>
        </Card>
      </form>
    </div>
  )
}

function ModelosTab() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h3 className="text-lg font-medium">Modelos de Mensagem</h3>
        <p className="text-sm text-muted-foreground">
          Gerencie os templates para cada canal de comunicação.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Mail className="w-5 h-5 text-primary" />
              E-mail
            </CardTitle>
            <CardDescription>
              Crie templates ricos com formatação HTML e imagens para disparos por e-mail.
            </CardDescription>
          </CardHeader>
          <CardFooter className="mt-auto pt-6">
            <Button variant="outline" className="w-full" asChild>
              <Link to="/templates/email">Gerenciar E-mails</Link>
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <svg
                xmlns="http://www.w3.org/2000/svg"
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                className="text-emerald-600"
              >
                <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
              </svg>
              WhatsApp (Meta)
            </CardTitle>
            <CardDescription>
              Importe os templates pré-aprovados na Meta e defina as variáveis para o preenchimento.
            </CardDescription>
          </CardHeader>
          <CardFooter className="mt-auto pt-6">
            <Button variant="outline" className="w-full" asChild>
              <Link to="/templates/whatsapp">Gerenciar WhatsApp</Link>
            </Button>
          </CardFooter>
        </Card>

        <Card className="flex flex-col">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Smartphone className="w-5 h-5 text-purple-600" />
              SMS
            </CardTitle>
            <CardDescription>
              Cadastre textos curtos e dinâmicos para avisos rápidos via SMS.
            </CardDescription>
          </CardHeader>
          <CardFooter className="mt-auto pt-6">
            <Button variant="outline" className="w-full" asChild>
              <Link to="/templates/sms">Gerenciar SMS</Link>
            </Button>
          </CardFooter>
        </Card>
      </div>
    </div>
  )
}

function AparenciaTab() {
  const { theme, setTheme, color, setColor } = useTheme()

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h3 className="text-lg font-medium">Aparência e Personalização</h3>
        <p className="text-sm text-muted-foreground">
          Adapte as cores e o tema visual do seu ambiente.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Tema do Sistema</CardTitle>
          <CardDescription>
            Escolha entre o modo claro, escuro ou siga a configuração do seu dispositivo.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex gap-4">
            <Button
              variant={theme === 'light' ? 'default' : 'outline'}
              onClick={() => setTheme('light')}
              className="w-32"
            >
              Claro
            </Button>
            <Button
              variant={theme === 'dark' ? 'default' : 'outline'}
              onClick={() => setTheme('dark')}
              className="w-32"
            >
              Escuro
            </Button>
            <Button
              variant={theme === 'system' ? 'default' : 'outline'}
              onClick={() => setTheme('system')}
              className="w-32"
            >
              Automático
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Cor de Destaque</CardTitle>
          <CardDescription>
            Selecione a cor principal que será utilizada em botões, links e menus.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-4">
            <button
              className={cn(
                'w-12 h-12 rounded-full ring-offset-2 ring-offset-background transition-all hover:scale-105',
                'bg-[#8A05BE]',
                color === 'purple' && 'ring-2 ring-[#8A05BE] scale-110',
              )}
              onClick={() => setColor('purple')}
              title="Roxo Nubank (Padrão)"
            />
            <button
              className={cn(
                'w-12 h-12 rounded-full ring-offset-2 ring-offset-background transition-all hover:scale-105',
                'bg-blue-600',
                color === 'blue' && 'ring-2 ring-blue-600 scale-110',
              )}
              onClick={() => setColor('blue')}
              title="Azul"
            />
            <button
              className={cn(
                'w-12 h-12 rounded-full ring-offset-2 ring-offset-background transition-all hover:scale-105',
                'bg-emerald-600',
                color === 'green' && 'ring-2 ring-emerald-600 scale-110',
              )}
              onClick={() => setColor('green')}
              title="Verde"
            />
            <button
              className={cn(
                'w-12 h-12 rounded-full ring-offset-2 ring-offset-background transition-all hover:scale-105',
                'bg-orange-500',
                color === 'orange' && 'ring-2 ring-orange-500 scale-110',
              )}
              onClick={() => setColor('orange')}
              title="Laranja"
            />
            <button
              className={cn(
                'w-12 h-12 rounded-full ring-offset-2 ring-offset-background transition-all hover:scale-105',
                'bg-rose-600',
                color === 'rose' && 'ring-2 ring-rose-600 scale-110',
              )}
              onClick={() => setColor('rose')}
              title="Rosa"
            />
            <button
              className={cn(
                'w-12 h-12 rounded-full ring-offset-2 ring-offset-background transition-all hover:scale-105',
                'bg-zinc-800 dark:bg-zinc-200',
                color === 'zinc' && 'ring-2 ring-zinc-800 dark:ring-zinc-200 scale-110',
              )}
              onClick={() => setColor('zinc')}
              title="Neutro"
            />
          </div>
        </CardContent>
      </Card>
    </div>
  )
}
