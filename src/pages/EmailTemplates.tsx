import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Switch } from '@/components/ui/switch'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  ArrowLeft,
  Plus,
  Mail,
  Trash2,
  Loader2,
  Paperclip,
  Image as ImageIcon,
  Pencil,
} from 'lucide-react'
import { toast } from 'sonner'
import { extractAllVariables } from '@/lib/parse-variables'
import { VariableMappingEditor } from '@/components/VariableMappingEditor'
import type { VariableMapping } from '@/lib/template-schema'
import { TemplateHeaderImageUploader } from '@/components/TemplateHeaderImageUploader'
import { TemplateAttachmentUploader } from '@/components/TemplateAttachmentUploader'

export default function EmailTemplates() {
  const [templates, setTemplates] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [formData, setFormData] = useState({
    nome: '',
    assunto: '',
    corpo: '',
    cabecalho_url: '',
    rodape_assinatura: '',
    tem_anexo: false,
    attachment_url: '',
    attachment_name: '',
    attachment_type: '',
  })
  const [mapeamentoVariaveis, setMapeamentoVariaveis] = useState<VariableMapping>({})

  const detectedVariables = useMemo(
    () => extractAllVariables(formData.assunto, formData.corpo),
    [formData.assunto, formData.corpo],
  )

  const loadTemplates = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('email_templates')
      .select('*')
      .order('created_at', { ascending: false })
    if (error) {
      toast.error('Erro ao carregar modelos.')
    } else {
      setTemplates(data || [])
    }
    setLoading(false)
  }

  useEffect(() => {
    loadTemplates()
  }, [])

  const handleNew = () => {
    setEditingId(null)
    setFormData({
      nome: '',
      assunto: '',
      corpo: '',
      cabecalho_url: '',
      rodape_assinatura: '',
      tem_anexo: false,
      attachment_url: '',
      attachment_name: '',
      attachment_type: '',
    })
    setMapeamentoVariaveis({})
    setOpen(true)
  }

  const openEdit = (t: any) => {
    setEditingId(t.id)
    setFormData({
      nome: t.nome,
      assunto: t.assunto,
      corpo: t.corpo,
      cabecalho_url: t.cabecalho_url || '',
      rodape_assinatura: t.rodape_assinatura || '',
      tem_anexo: t.tem_anexo || false,
      attachment_url: t.attachment_url || '',
      attachment_name: t.attachment_name || '',
      attachment_type: t.attachment_type || '',
    })
    setMapeamentoVariaveis((t.mapeamento_variaveis as VariableMapping) || {})
    setOpen(true)
  }

  const handleSave = async () => {
    if (!formData.nome || !formData.assunto || !formData.corpo) {
      toast.error('Preencha os campos obrigatórios (Nome, Assunto, Corpo).')
      return
    }
    setSaving(true)
    try {
      const payload = {
        ...formData,
        cabecalho_url: formData.cabecalho_url || null,
        rodape_assinatura: formData.rodape_assinatura || null,
        attachment_url: formData.tem_anexo ? formData.attachment_url || null : null,
        attachment_name: formData.tem_anexo ? formData.attachment_name || null : null,
        attachment_type: formData.tem_anexo ? formData.attachment_type || null : null,
        mapeamento_variaveis: mapeamentoVariaveis,
      }
      if (editingId) {
        const { error } = await (supabase as any)
          .from('email_templates')
          .update(payload)
          .eq('id', editingId)
        if (error) throw error
        toast.success('Modelo atualizado com sucesso!')
      } else {
        const { error } = await (supabase as any).from('email_templates').insert(payload)
        if (error) throw error
        toast.success('Modelo salvo com sucesso!')
      }
      setOpen(false)
      loadTemplates()
    } catch (err: any) {
      toast.error('Erro ao salvar modelo', { description: err.message })
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Deseja realmente excluir este modelo?')) return
    const { error } = await supabase.from('email_templates').delete().eq('id', id)
    if (error) {
      toast.error('Erro ao excluir modelo.')
    } else {
      toast.success('Modelo excluído.')
      loadTemplates()
    }
  }

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Link
            to="/configuracoes"
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Voltar para Configurações
          </Link>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            Modelos de E-mail
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Crie e edite os templates de e-mail com assunto, corpo, imagens e assinaturas.
          </p>
        </div>
        <Button onClick={handleNew} className="whitespace-nowrap">
          <Plus className="w-4 h-4 mr-2" /> Novo Modelo
        </Button>
      </div>

      <div className="p-6 flex-1 min-h-0">
        <div className="bg-white border border-border rounded-lg shadow-sm h-full overflow-hidden flex flex-col">
          {loading ? (
            <div className="flex-1 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : (
            <div className="flex-1 overflow-auto">
              <Table>
                <TableHeader className="bg-slate-50 sticky top-0 z-10">
                  <TableRow>
                    <TableHead>Nome do Modelo</TableHead>
                    <TableHead>Assunto</TableHead>
                    <TableHead>Anexo</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center p-8 text-muted-foreground">
                        Nenhum modelo cadastrado.
                      </TableCell>
                    </TableRow>
                  ) : (
                    templates.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium flex items-center gap-2">
                          <Mail className="w-4 h-4 text-muted-foreground" /> {t.nome}
                        </TableCell>
                        <TableCell className="text-muted-foreground truncate max-w-xs">
                          {t.assunto}
                        </TableCell>
                        <TableCell>
                          {t.tem_anexo ? (
                            <span className="text-xs bg-emerald-100 text-emerald-800 px-2 py-1 rounded-full font-medium flex items-center w-fit gap-1">
                              <Paperclip className="w-3 h-3" /> Sim
                            </span>
                          ) : (
                            <span className="text-xs text-slate-500">Não</span>
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex items-center justify-end gap-1">
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => openEdit(t)}
                              className="text-primary hover:bg-primary/10"
                            >
                              <Pencil className="w-4 h-4" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => handleDelete(t.id)}
                              className="text-destructive hover:bg-destructive/10"
                            >
                              <Trash2 className="w-4 h-4" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      </div>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="sm:max-w-[700px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Editar Modelo de E-mail' : 'Novo Modelo de E-mail'}
            </DialogTitle>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label>Nome do Modelo (Interno)</Label>
                <Input
                  placeholder="Ex: Cobrança IPTU 2025"
                  value={formData.nome}
                  onChange={(e) => setFormData({ ...formData, nome: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Assunto do E-mail</Label>
                <Input
                  placeholder="Aviso Importante: Seu IPTU"
                  value={formData.assunto}
                  onChange={(e) => setFormData({ ...formData, assunto: e.target.value })}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label className="flex items-center gap-2 font-medium">
                <ImageIcon className="w-4 h-4 text-primary" /> Imagem de Cabeçalho (Banner)
              </Label>
              <p className="text-xs text-muted-foreground">
                A imagem configurada aparecerá no topo do HTML do e-mail enviado ao contribuinte.
              </p>
              <TemplateHeaderImageUploader
                value={formData.cabecalho_url}
                onChange={(url) => setFormData({ ...formData, cabecalho_url: url })}
                disabled={saving}
              />
            </div>

            <div className="space-y-2">
              <Label>Corpo da Mensagem</Label>
              <Textarea
                className="min-h-[150px]"
                placeholder="Olá {{nome_contribuinte}}, verificamos que o débito da inscrição {{cadastro}} no valor de {{valor_total}}..."
                value={formData.corpo}
                onChange={(e) => setFormData({ ...formData, corpo: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Variáveis suportadas: {`{{nome}}, {{cadastro}}, {{endereco}}, {{valor_total}}`}
              </p>
            </div>

            <VariableMappingEditor
              variables={detectedVariables}
              mapping={mapeamentoVariaveis}
              onMappingChange={setMapeamentoVariaveis}
            />

            <div className="space-y-2">
              <Label>Assinatura (Rodapé)</Label>
              <Textarea
                className="min-h-[80px]"
                placeholder="Atenciosamente, Secretaria da Fazenda."
                value={formData.rodape_assinatura}
                onChange={(e) => setFormData({ ...formData, rodape_assinatura: e.target.value })}
              />
            </div>

            <div className="space-y-3 p-4 border border-border rounded-lg bg-slate-50">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-sm font-semibold flex items-center gap-2 text-slate-800">
                    <Paperclip className="w-4 h-4 text-primary" /> Anexo Padrão (opcional)
                  </Label>
                  <p className="text-xs text-muted-foreground">
                    O e-mail enviará este arquivo anexado (ex: cartilha informativa ou banner em
                    PDF/Imagem).
                  </p>
                </div>
                <Switch
                  checked={formData.tem_anexo}
                  onCheckedChange={(c) =>
                    setFormData({
                      ...formData,
                      tem_anexo: c,
                    })
                  }
                />
              </div>

              {formData.tem_anexo && (
                <div className="pt-2 border-t border-slate-200">
                  <TemplateAttachmentUploader
                    value={formData.attachment_url}
                    attachmentName={formData.attachment_name}
                    attachmentType={formData.attachment_type}
                    onChange={(att) =>
                      setFormData({
                        ...formData,
                        attachment_url: att.url,
                        attachment_name: att.name,
                        attachment_type: att.type,
                      })
                    }
                    onRemove={() =>
                      setFormData({
                        ...formData,
                        attachment_url: '',
                        attachment_name: '',
                        attachment_type: '',
                      })
                    }
                    disabled={saving}
                  />
                </div>
              )}
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Salvar Modelo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
