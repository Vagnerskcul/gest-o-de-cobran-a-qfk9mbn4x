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
import { ArrowLeft, Plus, MessageSquare, Trash2, Loader2, Pencil } from 'lucide-react'
import { toast } from 'sonner'
import { extractAllVariables } from '@/lib/parse-variables'
import { VariableMappingEditor } from '@/components/VariableMappingEditor'
import type { VariableMapping } from '@/lib/template-schema'

export default function SmsTemplates() {
  const [templates, setTemplates] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [openTemplate, setOpenTemplate] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)

  const [formTemplate, setFormTemplate] = useState({ nome: '', texto: '' })
  const [mapeamentoVariaveis, setMapeamentoVariaveis] = useState<VariableMapping>({})

  const detectedVariables = useMemo(
    () => extractAllVariables(formTemplate.texto),
    [formTemplate.texto],
  )

  const loadData = async () => {
    setLoading(true)
    const { data, error } = await supabase
      .from('sms_templates')
      .select('*')
      .order('created_at', { ascending: false })

    if (error) toast.error('Erro ao carregar templates.')
    else setTemplates(data || [])
    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [])

  const handleNew = () => {
    setEditingId(null)
    setFormTemplate({ nome: '', texto: '' })
    setMapeamentoVariaveis({})
    setOpenTemplate(true)
  }

  const openEdit = (t: any) => {
    setEditingId(t.id)
    setFormTemplate({ nome: t.nome, texto: t.texto })
    setMapeamentoVariaveis((t.mapeamento_variaveis as VariableMapping) || {})
    setOpenTemplate(true)
  }

  const handleSave = async () => {
    if (!formTemplate.nome || !formTemplate.texto) {
      toast.error('Preencha os campos obrigatórios.')
      return
    }
    setSaving(true)

    const payload = { ...formTemplate, mapeamento_variaveis: mapeamentoVariaveis }

    let error
    if (editingId) {
      const res = await supabase.from('sms_templates').update(payload).eq('id', editingId)
      error = res.error
    } else {
      const res = await supabase.from('sms_templates').insert(payload)
      error = res.error
    }

    setSaving(false)

    if (error) {
      toast.error('Erro ao salvar template.')
    } else {
      toast.success(
        editingId ? 'Template atualizado com sucesso!' : 'Template cadastrado com sucesso!',
      )
      setOpenTemplate(false)
      loadData()
    }
  }

  const handleDelete = async (id: string) => {
    if (!confirm('Excluir este template?')) return
    await supabase.from('sms_templates').delete().eq('id', id)
    loadData()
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
            Modelos de SMS
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Gerencie os textos para disparos curtos de SMS.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button onClick={handleNew}>
            <Plus className="w-4 h-4 mr-2" /> Novo Template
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
                    <TableHead>Nome do Template</TableHead>
                    <TableHead>Texto</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={3} className="text-center p-8 text-muted-foreground">
                        Nenhum template de SMS cadastrado.
                      </TableCell>
                    </TableRow>
                  ) : (
                    templates.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium flex items-center gap-2 text-sm">
                          <MessageSquare className="w-4 h-4 text-purple-600" /> {t.nome}
                        </TableCell>
                        <TableCell className="max-w-[400px]">
                          <p className="text-xs text-muted-foreground truncate" title={t.texto}>
                            {t.texto}
                          </p>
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

      <Dialog open={openTemplate} onOpenChange={setOpenTemplate}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              {editingId ? 'Editar Template de SMS' : 'Novo Template de SMS'}
            </DialogTitle>
            <DialogDescription>
              Crie ou altere um texto curto para disparo via provedor de SMS.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-4">
            <div className="space-y-2">
              <Label>Nome de Identificação</Label>
              <Input
                placeholder="ex: Cobrança Curta IPTU"
                value={formTemplate.nome}
                onChange={(e) => setFormTemplate({ ...formTemplate, nome: e.target.value })}
              />
            </div>

            <div className="space-y-2">
              <Label>Texto da Mensagem</Label>
              <Textarea
                className="min-h-[100px]"
                placeholder="Evite textos muito longos. Você pode usar {{nome}}, {{cadastro}}, {{valor_total}}..."
                value={formTemplate.texto}
                onChange={(e) => setFormTemplate({ ...formTemplate, texto: e.target.value })}
              />
            </div>

            <VariableMappingEditor
              variables={detectedVariables}
              mapping={mapeamentoVariaveis}
              onMappingChange={setMapeamentoVariaveis}
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenTemplate(false)}>
              Cancelar
            </Button>
            <Button
              onClick={handleSave}
              disabled={saving || !formTemplate.nome || !formTemplate.texto}
            >
              {saving && <Loader2 className="w-4 h-4 mr-2 animate-spin" />}
              Salvar Template
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
