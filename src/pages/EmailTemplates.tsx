import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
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
  ExternalLink,
  MousePointerClick,
  ArrowUp,
  ArrowDown,
} from 'lucide-react'
import { toast } from 'sonner'
import { extractAllVariables } from '@/lib/parse-variables'
import { VariableMappingEditor } from '@/components/VariableMappingEditor'
import type { VariableMapping } from '@/lib/template-schema'
import type { EmailCtaButton } from '@/services/campanhas'
import { TemplateHeaderImageUploader } from '@/components/TemplateHeaderImageUploader'
import { TemplateAttachmentUploader } from '@/components/TemplateAttachmentUploader'

export default function EmailTemplates() {
  const [templates, setTemplates] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [open, setOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  const totalPages = Math.max(1, Math.ceil(templates.length / pageSize))
  const paginatedTemplates = useMemo(() => {
    const start = (page - 1) * pageSize
    return templates.slice(start, start + pageSize)
  }, [templates, page, pageSize])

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
    cta_buttons: [] as EmailCtaButton[],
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
      cta_buttons: [],
    })
    setMapeamentoVariaveis({})
    setOpen(true)
  }

  const openEdit = (t: any) => {
    setEditingId(t.id)
    const rawButtons = Array.isArray(t.cta_buttons) ? t.cta_buttons : []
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
      cta_buttons: rawButtons,
    })
    setMapeamentoVariaveis((t.mapeamento_variaveis as VariableMapping) || {})
    setOpen(true)
  }

  const handleAddCtaButton = () => {
    setFormData((prev) => ({
      ...prev,
      cta_buttons: [
        ...prev.cta_buttons,
        { label: 'Quero parcelar ou quitar a vista?', url: 'https://wa.me/551433026000' },
      ],
    }))
  }

  const handleUpdateCtaButton = (index: number, field: 'label' | 'url', value: string) => {
    setFormData((prev) => {
      const updated = [...prev.cta_buttons]
      updated[index] = { ...updated[index], [field]: value }
      return { ...prev, cta_buttons: updated }
    })
  }

  const handleRemoveCtaButton = (index: number) => {
    setFormData((prev) => ({
      ...prev,
      cta_buttons: prev.cta_buttons.filter((_, i) => i !== index),
    }))
  }

  const handleMoveCtaButton = (index: number, direction: 'up' | 'down') => {
    setFormData((prev) => {
      const targetIndex = direction === 'up' ? index - 1 : index + 1
      if (targetIndex < 0 || targetIndex >= prev.cta_buttons.length) return prev
      const updated = [...prev.cta_buttons]
      const [moved] = updated.splice(index, 1)
      updated.splice(targetIndex, 0, moved)
      return { ...prev, cta_buttons: updated }
    })
  }

  const handleSave = async () => {
    if (!formData.nome || !formData.assunto || !formData.corpo) {
      toast.error('Preencha os campos obrigatórios (Nome, Assunto, Corpo).')
      return
    }
    setSaving(true)
    try {
      const cleanedCtaButtons = formData.cta_buttons
        .map((b) => ({ label: (b.label || '').trim(), url: (b.url || '').trim() }))
        .filter((b) => b.label.length > 0 && b.url.length > 0)

      const payload = {
        ...formData,
        cabecalho_url: formData.cabecalho_url || null,
        rodape_assinatura: formData.rodape_assinatura || null,
        attachment_url: formData.tem_anexo ? formData.attachment_url || null : null,
        attachment_name: formData.tem_anexo ? formData.attachment_name || null : null,
        attachment_type: formData.tem_anexo ? formData.attachment_type || null : null,
        cta_buttons: cleanedCtaButtons,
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
            <div className="flex items-center justify-center h-48">
              <Loader2 className="w-6 h-6 animate-spin text-primary" />
            </div>
          ) : (
            <div className="space-y-3">
              <GridPaginationSelection
                totalCount={templates.length}
                currentPageCount={paginatedTemplates.length}
                currentPage={page}
                totalPages={totalPages}
                pageSize={pageSize}
                onPageChange={(p) => setPage(p)}
                onPageSizeChange={(sz) => {
                  setPageSize(sz)
                  setPage(1)
                }}
                pageSizeOptions={[10, 20, 50, 100]}
                itemName="modelos"
                showSelectionButtons={false}
              />

              <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead>Nome</TableHead>
                      <TableHead>Assunto</TableHead>
                      <TableHead>Anexo</TableHead>
                      <TableHead className="text-right">Ações</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedTemplates.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center p-8 text-muted-foreground">
                          Nenhum modelo cadastrado.
                        </TableCell>
                      </TableRow>
                    ) : (
                      paginatedTemplates.map((t) => (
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

              <GridPaginationSelection
                totalCount={templates.length}
                currentPageCount={paginatedTemplates.length}
                currentPage={page}
                totalPages={totalPages}
                pageSize={pageSize}
                onPageChange={(p) => setPage(p)}
                onPageSizeChange={(sz) => {
                  setPageSize(sz)
                  setPage(1)
                }}
                pageSizeOptions={[10, 20, 50, 100]}
                itemName="modelos"
                showSelectionButtons={false}
              />
            </div>
          )}{' '}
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

            {/* Seção de Botões de Ação (CTA) */}
            <div className="space-y-3 p-4 border border-border rounded-lg bg-emerald-50/40 border-emerald-200">
              <div className="flex items-center justify-between">
                <div className="space-y-0.5">
                  <Label className="text-sm font-semibold flex items-center gap-2 text-emerald-950">
                    <MousePointerClick className="w-4 h-4 text-emerald-600" />
                    Botões de Ação (CTA) no E-mail
                  </Label>
                  <p className="text-xs text-emerald-800">
                    Adicione botões destacados exibidos abaixo do corpo da mensagem com link direto
                    (ex: WhatsApp, parcelamento, portal).
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={handleAddCtaButton}
                  className="bg-white border-emerald-300 text-emerald-800 hover:bg-emerald-100"
                >
                  <Plus className="w-3.5 h-3.5 mr-1" /> Adicionar Botão
                </Button>
              </div>

              {formData.cta_buttons.length === 0 ? (
                <div className="text-xs text-muted-foreground bg-white/80 p-3 rounded border border-dashed border-emerald-200 text-center">
                  Nenhum botão de ação configurado para este modelo. Clique em &quot;Adicionar
                  Botão&quot; para criar um.
                </div>
              ) : (
                <div className="space-y-2.5 pt-1">
                  {formData.cta_buttons.map((btn, idx) => (
                    <div
                      key={idx}
                      className="p-3 bg-white border border-emerald-200 rounded-md shadow-xs space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2 pb-1 border-b border-slate-100">
                        <span className="text-xs font-semibold text-emerald-900 flex items-center gap-1.5">
                          <ExternalLink className="w-3.5 h-3.5 text-emerald-600" /> Botão #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-slate-500 hover:text-slate-800"
                            disabled={idx === 0}
                            onClick={() => handleMoveCtaButton(idx, 'up')}
                            title="Mover para cima"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-slate-500 hover:text-slate-800"
                            disabled={idx === formData.cta_buttons.length - 1}
                            onClick={() => handleMoveCtaButton(idx, 'down')}
                            title="Mover para baixo"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-6 w-6 text-destructive hover:bg-destructive/10"
                            onClick={() => handleRemoveCtaButton(idx)}
                            title="Remover botão"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-600">Texto do Rótulo</Label>
                          <Input
                            className="h-8 text-xs bg-slate-50/60"
                            placeholder="Ex: Quero parcelar ou quitar a vista?"
                            value={btn.label}
                            onChange={(e) => handleUpdateCtaButton(idx, 'label', e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label className="text-[11px] text-slate-600">URL do Hiperlink</Label>
                          <Input
                            className="h-8 text-xs bg-slate-50/60"
                            placeholder="Ex: https://wa.me/551433026000"
                            value={btn.url}
                            onChange={(e) => handleUpdateCtaButton(idx, 'url', e.target.value)}
                          />
                        </div>
                      </div>

                      {/* Pré-visualização do botão individual */}
                      {btn.label && (
                        <div className="pt-1 flex justify-center">
                          <span className="inline-block bg-emerald-600 text-white font-medium text-xs px-4 py-2 rounded-md shadow-xs">
                            {btn.label}
                          </span>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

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
