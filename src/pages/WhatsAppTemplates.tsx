import { useEffect, useState, useMemo } from 'react'
import { Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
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
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ArrowLeft,
  Plus,
  MessageCircle,
  Trash2,
  Loader2,
  DownloadCloud,
  Tags,
  Pencil,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { extractAllVariables } from '@/lib/parse-variables'
import { VariableMappingEditor } from '@/components/VariableMappingEditor'
import type { VariableMapping } from '@/lib/template-schema'

export default function WhatsAppTemplates() {
  const [templates, setTemplates] = useState<any[]>([])
  const [tipos, setTipos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [openTemplate, setOpenTemplate] = useState(false)
  const [openTipo, setOpenTipo] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [formTemplate, setFormTemplate] = useState({
    nome_meta: '',
    variaveis_str: '',
    tipo_id: '',
    texto_completo: '',
  })
  const [mapeamentoVariaveis, setMapeamentoVariaveis] = useState<VariableMapping>({})

  const detectedVariables = useMemo(
    () => extractAllVariables(formTemplate.texto_completo, formTemplate.variaveis_str),
    [formTemplate.texto_completo, formTemplate.variaveis_str],
  )

  const loadData = async () => {
    setLoading(true)
    const [tRes, typeRes] = await Promise.all([
      supabase
        .from('whatsapp_templates')
        .select('*, tipos_mensagem(nome)')
        .order('created_at', { ascending: false }),
      supabase.from('tipos_mensagem').select('*').order('nome'),
    ])

    if (tRes.error) toast.error('Erro ao carregar templates.')
    else setTemplates(tRes.data || [])

    if (typeRes.error) toast.error('Erro ao carregar tipos.')
    else setTipos(typeRes.data || [])

    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleSaveTipo = async () => {
    if (!formTipo.nome) return
    setSaving(true)
    const { error } = await supabase.from('tipos_mensagem').insert({ nome: formTipo.nome })
    setSaving(false)
    if (error) {
      toast.error('Erro ao salvar tipo.')
    } else {
      toast.success('Tipo criado com sucesso!')
      setOpenTipo(false)
      setFormTipo({ nome: '' })
      loadData()
    }
  }

  const handleNewTemplate = () => {
    setEditingId(null)
    setFormTemplate({ nome_meta: '', variaveis_str: '', tipo_id: '', texto_completo: '' })
    setMapeamentoVariaveis({})
    setOpenTemplate(true)
  }

  const openEdit = (t: any) => {
    setEditingId(t.id)
    setFormTemplate({
      nome_meta: t.nome_meta,
      variaveis_str: (t.variaveis || []).join(', '),
      tipo_id: t.tipo_id || '',
      texto_completo: t.texto_completo || '',
    })
    setMapeamentoVariaveis((t.mapeamento_variaveis as VariableMapping) || {})
    setOpenTemplate(true)
  }

  const handleSaveTemplate = async () => {
    if (!formTemplate.nome_meta || !formTemplate.tipo_id) {
      toast.error('Preencha os campos obrigatórios.')
      return
    }
    setSaving(true)
    const variaveis = formTemplate.variaveis_str
      .split(',')
      .map((v) => v.trim())
      .filter(Boolean)

    const payload = {
      nome_meta: formTemplate.nome_meta,
      tipo_id: formTemplate.tipo_id,
      variaveis,
      texto_completo: formTemplate.texto_completo,
      mapeamento_variaveis: mapeamentoVariaveis,
    }

    let error
    if (editingId) {
      const res = await supabase.from('whatsapp_templates').update(payload).eq('id', editingId)
      error = res.error
    } else {
      const res = await supabase.from('whatsapp_templates').insert(payload)
      error = res.error
    }

    setSaving(false)

    if (error) {
      toast.error('Erro ao salvar template.')
    } else {
      toast.success(
        editingId ? 'Template atualizado com sucesso!' : 'Template importado com sucesso!',
      )
      setOpenTemplate(false)
      loadData()
    }
  }

  const handleDeleteTemplate = async (id: string) => {
    if (!confirm('Excluir este template?')) return
    await supabase.from('whatsapp_templates').delete().eq('id', id)
    loadData()
  }

  const handleSimulateSync = async () => {
    toast.info('Simulando sincronização com a Meta API...')
    setLoading(true)
    await new Promise((r) => setTimeout(r, 1500))
    toast.success('Templates sincronizados e listados para cadastro.')
    setEditingId(null)
    setFormTemplate({
      ...formTemplate,
      nome_meta: 'cobranca_iptu_2025',
      variaveis_str: 'contribuinte, cadastro, endereco, valor_a_pagar',
      texto_completo:
        'Olá {{contribuinte}}, identificamos um débito de {{valor_a_pagar}} para o imóvel {{cadastro}} localizado em {{endereco}}.',
    })
    setMapeamentoVariaveis({})
    setOpenTemplate(true)
    setLoading(false)
  }

  const [formTipo, setFormTipo] = useState({ nome: '' })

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
            Modelos de WhatsApp (Meta)
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Importe as mensagens oficiais da Meta e vincule aos tipos de carteira.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => setOpenTipo(true)}>
            <Tags className="w-4 h-4 mr-2" /> Gerenciar Tipos
          </Button>
          <Button onClick={handleSimulateSync} variant="secondary">
            <DownloadCloud className="w-4 h-4 mr-2" /> Sincronizar Meta
          </Button>
          <Button onClick={handleNewTemplate}>
            <Plus className="w-4 h-4 mr-2" /> Importação Manual
          </Button>
        </div>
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
                    <TableHead>Nome do Template (Meta)</TableHead>
                    <TableHead>Tipo / Finalidade</TableHead>
                    <TableHead>Texto Completo (Exemplo)</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={4} className="text-center p-8 text-muted-foreground">
                        Nenhum template do WhatsApp cadastrado.
                      </TableCell>
                    </TableRow>
                  ) : (
                    templates.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium flex items-center gap-2 font-mono text-sm">
                          <MessageCircle className="w-4 h-4 text-emerald-600" /> {t.nome_meta}
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-slate-50">
                            {t.tipos_mensagem?.nome || 'Sem Categoria'}
                          </Badge>
                        </TableCell>
                        <TableCell className="max-w-[300px]">
                          <div className="flex flex-col gap-1.5">
                            <p
                              className="text-xs text-muted-foreground truncate"
                              title={t.texto_completo}
                            >
                              {t.texto_completo || 'N/I'}
                            </p>
                            <div className="flex gap-1 flex-wrap">
                              {(t.variaveis || []).map((v: string, i: number) => (
                                <span
                                  key={i}
                                  className="text-[10px] bg-blue-50 text-blue-700 px-1.5 py-0.5 rounded border border-blue-100"
                                >
                                  {`{{${v}}}`}
                                </span>
                              ))}
                            </div>
                          </div>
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
                              onClick={() => handleDeleteTemplate(t.id)}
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

      <Dialog open={openTemplate} onOpenChange={setOpenTemplate}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editingId ? 'Editar Template' : 'Importar Template da Meta'}</DialogTitle>
            <DialogDescription>Gerencie o template aprovado no WhatsApp Manager.</DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Nome do Template (Meta)</Label>
              <Input
                placeholder="ex: cobranca_iptu_2025"
                value={formTemplate.nome_meta}
                onChange={(e) => setFormTemplate({ ...formTemplate, nome_meta: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Variáveis (separadas por vírgula)</Label>
              <Input
                placeholder="ex: contribuinte, cadastro, valor_a_pagar"
                value={formTemplate.variaveis_str}
                onChange={(e) =>
                  setFormTemplate({ ...formTemplate, variaveis_str: e.target.value })
                }
              />
              <p className="text-xs text-muted-foreground">
                Variáveis que o sistema deve injetar no envio deste template.
              </p>
            </div>

            <div className="space-y-2">
              <Label>Texto Completo (Exemplos nas Variáveis)</Label>
              <Textarea
                className="min-h-[80px]"
                placeholder="Olá {{contribuinte}}, seu boleto de {{valor_a_pagar}}..."
                value={formTemplate.texto_completo}
                onChange={(e) =>
                  setFormTemplate({ ...formTemplate, texto_completo: e.target.value })
                }
              />
            </div>

            <VariableMappingEditor
              variables={detectedVariables}
              mapping={mapeamentoVariaveis}
              onMappingChange={setMapeamentoVariaveis}
            />

            <div className="space-y-2">
              <Label>Tipo / Finalidade da Mensagem</Label>
              <Select
                value={formTemplate.tipo_id}
                onValueChange={(v) => setFormTemplate({ ...formTemplate, tipo_id: v })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione uma categoria..." />
                </SelectTrigger>
                <SelectContent>
                  {tipos.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.nome}
                    </SelectItem>
                  ))}
                  {tipos.length === 0 && (
                    <SelectItem value="empty" disabled>
                      Nenhum tipo cadastrado
                    </SelectItem>
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenTemplate(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSaveTemplate}
              disabled={saving || !formTemplate.tipo_id || !formTemplate.nome_meta}
            >
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              {editingId ? 'Salvar Alterações' : 'Importar Template'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={openTipo} onOpenChange={setOpenTipo}>
        <DialogContent className="sm:max-w-[400px]">
          <DialogHeader>
            <DialogTitle>Cadastrar Tipo de Mensagem</DialogTitle>
            <DialogDescription>
              Crie categorias para organizar seus templates (ex: Cobrança IPTU, REFIS).
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Nome da Categoria</Label>
              <Input
                placeholder="ex: Cobrança IPTU Anos Anteriores"
                value={formTipo.nome}
                onChange={(e) => setFormTipo({ nome: e.target.value })}
              />
            </div>
            <div className="mt-4">
              <Label className="text-xs text-muted-foreground mb-2 block">
                Categorias Existentes:
              </Label>
              <div className="flex flex-wrap gap-2">
                {tipos.map((t) => (
                  <Badge key={t.id} variant="secondary">
                    {t.nome}
                  </Badge>
                ))}
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenTipo(false)}>
              Fechar
            </Button>
            <Button onClick={handleSaveTipo} disabled={saving || !formTipo.nome}>
              Adicionar Tipo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
