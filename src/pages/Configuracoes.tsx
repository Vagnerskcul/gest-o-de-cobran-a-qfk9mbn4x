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
import { Loader2, Save, Server, Shield } from 'lucide-react'
import { toast } from 'sonner'

export default function Configuracoes() {
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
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

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full p-6 space-y-6 overflow-auto">
      <div>
        <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
          Configurações do Sistema
        </h2>
        <p className="text-muted-foreground mt-1 text-sm">
          Gerencie as credenciais e configurações de integração da plataforma.
        </p>
      </div>

      <div className="max-w-3xl w-full">
        <form onSubmit={handleSave}>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Server className="w-5 h-5 text-primary" />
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

              <div className="flex items-center space-x-3 p-4 bg-slate-50 rounded-lg border border-border">
                <Switch
                  id="secure"
                  checked={formData.secure}
                  onCheckedChange={(c) => setFormData({ ...formData, secure: c })}
                />
                <div className="space-y-0.5">
                  <Label htmlFor="secure" className="flex items-center gap-1.5 cursor-pointer">
                    <Shield className="w-4 h-4 text-emerald-600" />
                    Usar Conexão Segura (SSL/TLS)
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    Recomendado para proteger o tráfego dos e-mails.
                  </p>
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
                Salvar Configurações
              </Button>
            </CardFooter>
          </Card>
        </form>

        <form onSubmit={handleSaveSms} className="mt-6">
          <Card>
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
                  className="text-purple-600"
                >
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
                Servidor de SMS
              </CardTitle>
              <CardDescription>
                Configure o provedor para realizar o disparo de mensagens SMS.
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
            <CardFooter className="flex justify-end border-t border-border bg-slate-50/50 p-4">
              <Button type="submit" disabled={savingSms}>
                {savingSms ? (
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                ) : (
                  <Save className="w-4 h-4 mr-2" />
                )}
                Salvar Configurações de SMS
              </Button>
            </CardFooter>
          </Card>
        </form>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-6">
          <Card>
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
                  className="text-primary"
                >
                  <rect width="20" height="16" x="2" y="4" rx="2" />
                  <path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7" />
                </svg>
                Modelos de E-mail
              </CardTitle>
              <CardDescription>
                Gerencie os templates de e-mail utilizados nas campanhas de cobrança.
              </CardDescription>
            </CardHeader>
            <CardFooter>
              <Button variant="outline" className="w-full" asChild>
                <a href="/templates/email">Configurar E-mails</a>
              </Button>
            </CardFooter>
          </Card>

          <Card>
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
                Modelos de WhatsApp (Meta)
              </CardTitle>
              <CardDescription>
                Importe e categorize as mensagens aprovadas na Meta API.
              </CardDescription>
            </CardHeader>
            <CardFooter className="mt-auto">
              <Button variant="outline" className="w-full" asChild>
                <a href="/templates/whatsapp">Configurar WhatsApp</a>
              </Button>
            </CardFooter>
          </Card>

          <Card>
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
                  className="text-purple-600"
                >
                  <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                </svg>
                Modelos de SMS
              </CardTitle>
              <CardDescription>Gerencie os textos para disparos curtos de SMS.</CardDescription>
            </CardHeader>
            <CardFooter className="mt-auto">
              <Button variant="outline" className="w-full" asChild>
                <a href="/templates/sms">Configurar SMS</a>
              </Button>
            </CardFooter>
          </Card>
        </div>
      </div>
    </div>
  )
}
