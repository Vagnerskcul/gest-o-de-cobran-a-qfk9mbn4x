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
  Play,
  Image as ImageIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { extractAllVariables } from '@/lib/parse-variables'
import { VariableMappingEditor } from '@/components/VariableMappingEditor'
import { TemplateHeaderImageUploader } from '@/components/TemplateHeaderImageUploader'
import type { VariableMapping } from '@/lib/template-schema'

export default function WhatsAppTemplates() {
  const [templates, setTemplates] = useState<any[]>([])
  const [tipos, setTipos] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [openTemplate, setOpenTemplate] = useState(false)
  const [openTipo, setOpenTipo] = useState(false)
  const [saving, setSaving] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formTipo, setFormTipo] = useState({ nome: '' })

  const [formTemplate, setFormTemplate] = useState({
    nome_meta: '',
    variaveis_str: '',
    tipo_id: '',
    texto_completo: '',
    header_type: 'NONE',
    header_media_url: '',
    parameter_format: 'auto',
  })
  const [mapeamentoVariaveis, setMapeamentoVariaveis] = useState<VariableMapping>({})

  const [openTest, setOpenTest] = useState(false)
  const [testForm, setTestForm] = useState({
    templateId: '',
    destination: '',
    headerMediaUrl: '',
    variables: {} as Record<string, string>,
  })
  const [testLoading, setTestLoading] = useState(false)
  const [testResult, setTestResult] = useState<any>(null)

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
    setFormTemplate({
      nome_meta: '',
      variaveis_str: '',
      tipo_id: '',
      texto_completo: '',
      header_type: 'NONE',
      header_media_url: '',
      parameter_format: 'auto',
    })
    setMapeamentoVariaveis({})
    setOpenTemplate(true)
  }

  const openEdit = (t: any) => {
    setEditingId(t.id)
    const cleanedVars = (t.variaveis || []).map((v: string) =>
      typeof v === 'string' ? v.replace(/^\{\{|\}\}$/g, '').trim() : String(v),
    )
    setFormTemplate({
      nome_meta: t.nome_meta,
      variaveis_str: cleanedVars.join(', '),
      tipo_id: t.tipo_id || '',
      texto_completo: t.texto_completo || '',
      header_type: t.header_type || 'NONE',
      header_media_url: t.header_media_url || '',
      parameter_format: t.parameter_format || 'auto',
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
    // Se o texto não possui variáveis, salva array vazio [].
    // Caso tenha variáveis digitadas manualmente ou no texto, limpa {{ }} e espaços.
    const rawVars = formTemplate.variaveis_str
      ? formTemplate.variaveis_str
          .split(',')
          .map((v) =>
            v
              .trim()
              .replace(/^\{\{|\}\}$/g, '')
              .trim(),
          )
          .filter(Boolean)
      : []

    // Se foram detectadas variáveis no texto, mescla mantendo a ordem sem duplicatas
    const varsFromText = extractAllVariables(formTemplate.texto_completo || '')
    const combinedVars = Array.from(new Set([...rawVars, ...varsFromText]))

    const payload = {
      nome_meta: formTemplate.nome_meta.trim(),
      tipo_id: formTemplate.tipo_id,
      variaveis: combinedVars,
      texto_completo: formTemplate.texto_completo,
      header_type: formTemplate.header_type || 'NONE',
      header_media_url: formTemplate.header_type === 'IMAGE' ? formTemplate.header_media_url : null,
      parameter_format: formTemplate.parameter_format || 'auto',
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
      header_type: 'NONE',
      header_media_url: '',
      texto_completo:
        'Olá {{contribuinte}}, identificamos um débito de {{valor_a_pagar}} para o imóvel {{cadastro}} localizado em {{endereco}}.',
    })
    setMapeamentoVariaveis({})
    setOpenTemplate(true)
    setLoading(false)
  }

  const getTemplateEffectiveVars = (t: any): string[] => {
    if (!t) return []
    const fromText = extractAllVariables(t.texto_completo || '')
    if (fromText.length > 0) return fromText
    if (Array.isArray(t.variaveis)) {
      return t.variaveis
        .map((v: any) =>
          typeof v === 'string' ? v.replace(/^\{\{|\}\}$/g, '').trim() : String(v).trim(),
        )
        .filter(Boolean)
    }
    return []
  }

  const handleTestTemplateChange = (templateId: string) => {
    const t = templates.find((tmp) => tmp.id === templateId)
    const vars = getTemplateEffectiveVars(t)
    const initialVars: Record<string, string> = {}
    vars.forEach((v: string) => {
      initialVars[v] = testForm.variables[v] || ''
    })
    setTestForm({
      ...testForm,
      templateId,
      headerMediaUrl: t?.header_media_url || '',
      variables: initialVars,
    })
  }

  const handleOpenTest = (templateId?: string) => {
    setTestResult(null)
    if (templateId) {
      const t = templates.find((tmp) => tmp.id === templateId)
      const vars = getTemplateEffectiveVars(t)
      const initialVars: Record<string, string> = {}
      vars.forEach((v: string) => {
        initialVars[v] = ''
      })
      setTestForm({
        templateId,
        destination: '',
        headerMediaUrl: t?.header_media_url || '',
        variables: initialVars,
      })
    } else {
      setTestForm({ templateId: '', destination: '', headerMediaUrl: '', variables: {} })
    }
    setOpenTest(true)
  }

  const handleSendTest = async () => {
    if (!testForm.templateId || !testForm.destination) {
      toast.error('Preencha o template e o número de destino.')
      return
    }
    setTestLoading(true)
    setTestResult(null)

    try {
      const { data, error } = await supabase.functions.invoke('typebot-webhook', {
        body: {
          isTest: true,
          templateId: testForm.templateId,
          testDestination: testForm.destination,
          headerMediaUrl: testForm.headerMediaUrl,
          testVariables: testForm.variables,
        },
      })

      if (error) {
        let rawResponse = error
        if (error.context && typeof error.context.json === 'function') {
          try {
            rawResponse = await error.context.json()
          } catch (e) {
            // ignore
          }
        }
        setTestResult(rawResponse)
        throw new Error(rawResponse.error || error.message || 'Erro na Edge Function')
      }

      if (!data.success) {
        setTestResult(data)
        throw new Error(data.error || 'Erro na operação de teste')
      }

      toast.success('Teste concluído!')
      setTestResult(data)
    } catch (err: any) {
      toast.error('Erro ao enviar teste', {
        description: err.message || 'Verifique o retorno detalhado da API.',
      })
      setTestResult((prev: any) => prev || { error: err.message || err })
    } finally {
      setTestLoading(false)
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
            Modelos de WhatsApp (Meta)
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Importe as mensagens oficiais da Meta e vincule aos tipos de carteira.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" onClick={() => handleOpenTest()}>
            <Play className="w-4 h-4 mr-2" /> Testar Disparo
          </Button>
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
                    <TableHead>Cabeçalho (Header)</TableHead>
                    <TableHead>Formato Parâmetros</TableHead>
                    <TableHead>Texto Completo (Exemplo)</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {templates.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center p-8 text-muted-foreground">
                        Nenhum template do WhatsApp cadastrado.
                      </TableCell>
                    </TableRow>
                  ) : (
                    templates.map((t) => (
                      <TableRow key={t.id}>
                        <TableCell className="font-medium font-mono text-sm">
                          <div className="flex items-center gap-2">
                            <MessageCircle className="w-4 h-4 text-emerald-600 shrink-0" />
                            <span>{t.nome_meta}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className="bg-slate-50">
                            {t.tipos_mensagem?.nome || 'Sem Categoria'}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {t.header_type === 'IMAGE' ? (
                            <div className="flex items-center gap-1.5 text-xs text-blue-700 bg-blue-50 px-2 py-1 rounded border border-blue-100 max-w-[180px]">
                              <ImageIcon className="w-3.5 h-3.5 shrink-0" />
                              <span className="font-medium">Imagem</span>
                              {t.header_media_url && (
                                <span
                                  className="text-[10px] text-muted-foreground truncate"
                                  title={t.header_media_url}
                                >
                                  ({t.header_media_url.replace(/^https?:\/\//, '')})
                                </span>
                              )}
                            </div>
                          ) : (
                            <span className="text-xs text-muted-foreground">Nenhum</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant="outline"
                            className={
                              t.parameter_format === 'named'
                                ? 'bg-purple-50 text-purple-700 border-purple-200 text-[11px]'
                                : t.parameter_format === 'positional'
                                  ? 'bg-blue-50 text-blue-700 border-blue-200 text-[11px]'
                                  : 'bg-slate-50 text-slate-700 border-slate-200 text-[11px]'
                            }
                          >
                            {t.parameter_format === 'named'
                              ? 'Nomeado'
                              : t.parameter_format === 'positional'
                                ? 'Posicional'
                                : 'Automático'}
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
                              onClick={() => handleOpenTest(t.id)}
                              className="text-blue-600 hover:bg-blue-50"
                              title="Testar Template"
                            >
                              <Play className="w-4 h-4" />
                            </Button>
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
              <Label>Formato dos parâmetros</Label>
              <Select
                value={formTemplate.parameter_format || 'auto'}
                onValueChange={(v) => setFormTemplate({ ...formTemplate, parameter_format: v })}
              >
                <SelectTrigger className="bg-white">
                  <SelectValue placeholder="Selecione o formato..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="auto">
                    Automático (tenta posicional com fallback para nomeado)
                  </SelectItem>
                  <SelectItem value="named">
                    Nomeado (parameter_name obrigatório, ex: refis_2026_cadastro)
                  </SelectItem>
                  <SelectItem value="positional">
                    Posicional (apenas type text, ex: prorrogacao_contrato)
                  </SelectItem>
                </SelectContent>
              </Select>
              <p className="text-[11px] text-muted-foreground">
                Define como os parâmetros do corpo da mensagem serão transmitidos para a API da
                Meta.
              </p>
            </div>

            {/* Cabeçalho de Mídia / Imagem */}
            <div className="p-3 bg-slate-50 border rounded-lg space-y-3">
              <div className="space-y-1">
                <Label className="text-xs font-semibold">
                  Cabeçalho do Modelo (Header na Meta)
                </Label>
                <p className="text-[11px] text-muted-foreground">
                  Se o template cadastrado no WhatsApp Manager foi aprovado com imagem ou cabeçalho,
                  configure aqui. As imagens enviadas são armazenadas diretamente no Supabase
                  Storage.
                </p>
              </div>

              <div className="space-y-3">
                <div className="space-y-1.5 max-w-xs">
                  <Label className="text-xs">Tipo de Cabeçalho</Label>
                  <Select
                    value={formTemplate.header_type}
                    onValueChange={(v) =>
                      setFormTemplate({
                        ...formTemplate,
                        header_type: v,
                        header_media_url: v === 'NONE' ? '' : formTemplate.header_media_url,
                      })
                    }
                  >
                    <SelectTrigger className="bg-white">
                      <SelectValue placeholder="Selecione o tipo..." />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="NONE">Nenhum / Apenas Texto</SelectItem>
                      <SelectItem value="IMAGE">Imagem (IMAGE header)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                {formTemplate.header_type === 'IMAGE' && (
                  <div className="space-y-2 pt-1 border-t border-slate-200">
                    <Label className="text-xs font-medium text-slate-800">
                      Upload da Imagem do Cabeçalho
                    </Label>
                    <TemplateHeaderImageUploader
                      value={formTemplate.header_media_url}
                      onChange={(url) =>
                        setFormTemplate({ ...formTemplate, header_media_url: url })
                      }
                      disabled={saving}
                    />
                  </div>
                )}
              </div>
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
      <Dialog open={openTest} onOpenChange={setOpenTest}>
        <DialogContent className="sm:max-w-[600px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Testar Disparo de Template</DialogTitle>
            <DialogDescription>
              Envie uma mensagem de teste para verificar a integração com a API da Meta e o
              preenchimento de variáveis.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Template</Label>
              <Select value={testForm.templateId} onValueChange={handleTestTemplateChange}>
                <SelectTrigger>
                  <SelectValue placeholder="Selecione um template para testar..." />
                </SelectTrigger>
                <SelectContent>
                  {templates.map((t) => (
                    <SelectItem key={t.id} value={t.id}>
                      {t.nome_meta}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label>Número de Destino (WhatsApp)</Label>
              <Input
                placeholder="ex: 5511999999999"
                value={testForm.destination}
                onChange={(e) => setTestForm({ ...testForm, destination: e.target.value })}
              />
              <p className="text-[10px] text-muted-foreground">
                Insira o DDI + DDD + Número (apenas números)
              </p>
            </div>

            {templates.find((t) => t.id === testForm.templateId)?.header_type === 'IMAGE' && (
              <div className="space-y-2 p-3 bg-blue-50/50 border border-blue-100 rounded-lg">
                <Label className="text-xs font-semibold flex items-center gap-1.5 text-blue-900">
                  <ImageIcon className="w-3.5 h-3.5 text-blue-600" />
                  Imagem do Cabeçalho para Teste
                </Label>
                <TemplateHeaderImageUploader
                  value={testForm.headerMediaUrl}
                  onChange={(url) => setTestForm({ ...testForm, headerMediaUrl: url })}
                  disabled={testLoading}
                />
              </div>
            )}

            {testForm.templateId &&
              (Object.keys(testForm.variables).length > 0 ? (
                <div className="space-y-3 p-3 bg-slate-50 border border-border rounded-lg">
                  <Label className="text-xs font-semibold">Variáveis do Template</Label>
                  <div className="grid gap-2">
                    {Object.keys(testForm.variables).map((v) => (
                      <div key={v} className="grid grid-cols-[120px_1fr] items-center gap-2">
                        <span className="text-xs font-mono text-right truncate" title={`{{${v}}}`}>
                          {`{{${v}}}`}
                        </span>
                        <Input
                          className="h-8 text-sm"
                          placeholder="Valor de teste"
                          value={testForm.variables[v]}
                          onChange={(e) =>
                            setTestForm({
                              ...testForm,
                              variables: { ...testForm.variables, [v]: e.target.value },
                            })
                          }
                        />
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="p-3 bg-emerald-50 border border-emerald-200 rounded-lg text-xs text-emerald-800 flex items-center gap-2">
                  <span>
                    ✓ Este template não requer variáveis. O envio será feito sem parâmetros
                    adicionais no corpo.
                  </span>
                </div>
              ))}

            {testResult && (
              <div className="space-y-2 pt-2 border-t border-border mt-4">
                <Label className="flex items-center gap-2">
                  Retorno da API
                  {testResult.success ? (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700">
                      Sucesso
                    </span>
                  ) : (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-red-100 text-red-700">
                      Erro
                    </span>
                  )}
                </Label>
                <pre className="bg-slate-900 text-slate-50 p-3 rounded-md text-[10px] overflow-auto max-h-[200px] whitespace-pre-wrap">
                  {JSON.stringify(testResult, null, 2)}
                </pre>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setOpenTest(false)}>
              Fechar
            </Button>
            <Button
              onClick={handleSendTest}
              disabled={testLoading || !testForm.templateId || !testForm.destination}
            >
              {testLoading ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Play className="w-4 h-4 mr-2" />
              )}
              Enviar Teste
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
