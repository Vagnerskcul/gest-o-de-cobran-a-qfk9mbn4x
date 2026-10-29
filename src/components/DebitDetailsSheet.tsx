import { useState, useEffect } from 'react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { supabase } from '@/lib/supabase/client'
import {
  Loader2,
  Plus,
  RefreshCw,
  Mail,
  Phone,
  MessageSquare,
  MapPin,
  User,
  Receipt,
  AlertCircle,
  Wand2,
  Sparkles,
  Edit2,
  Trash2,
  AlertTriangle,
  Skull,
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { DisparoManualModal } from './DisparoManualModal'
import { ContatoEditor } from './ContatoEditor'
import { EnriquecerAssertivaModal } from './EnriquecerAssertivaModal'
import { higienizarContatosContribuintes } from '@/services/higienizacao'
import {
  resolverDadosCadastrais,
  resolverContribuintePorCrc,
} from '@/services/reconexao-tributaria'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { formatCurrency } from '@/lib/utils'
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
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'

interface DebitDetailsSheetProps {
  debitoId: number | null
  carteiraId: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function DebitDetailsSheet({
  debitoId,
  carteiraId,
  open,
  onOpenChange,
}: DebitDetailsSheetProps) {
  const [loading, setLoading] = useState(false)
  const [debito, setDebito] = useState<any>(null)

  const [addContactOpen, setAddContactOpen] = useState(false)
  const [selectedCrc, setSelectedCrc] = useState<number | null>(null)
  const [newContactTipo, setNewContactTipo] = useState('telefone_celular')
  const [newContactValor, setNewContactValor] = useState('')
  const [savingContact, setSavingContact] = useState(false)

  // Enriquecimento e Higienização dentro do painel de detalhes do débito
  const [assertivaContrib, setAssertivaContrib] = useState<any>(null)
  const [editorContrib, setEditorContrib] = useState<any>(null)
  const [higienizandoCrc, setHigienizandoCrc] = useState<number | null>(null)

  useEffect(() => {
    if (open && debitoId) {
      loadDetails()
    } else {
      setDebito(null)
    }
  }, [open, debitoId])

  const loadDetails = async () => {
    setLoading(true)

    // Buscar cadastro pelo modelo novo: carteira_itens ou direto de Fisico/Contribuintes
    let ciItem: any = null
    const { data: ciRows } = await (supabase as any)
      .from('carteira_itens')
      .select('*')
      .eq('id_origem', debitoId)
      .limit(1)

    if (ciRows && ciRows.length > 0) {
      ciItem = ciRows[0]
    }

    // Carregar baixas registradas para o item
    let itemBaixas: any[] = []
    if (ciItem?.id) {
      const { data: bData } = await (supabase as any)
        .from('baixas_carteira_itens')
        .select('*')
        .eq('carteira_item_id', ciItem.id)
      if (bData) itemBaixas = bData
    }

    // Resolver dados cadastrais reais
    const dadosCadastrais = await resolverDadosCadastrais(
      ciItem?.setor_origem || 'Imobiliario',
      debitoId,
    )

    // Se tiver contribuinte identificado ou CRC, buscar contatos enriquecidos
    let contribuintesList: any[] = []
    if (dadosCadastrais.crc) {
      const { data: cData } = await supabase
        .from('Contribuintes')
        .select('*, contatos(*)')
        .eq('CRC', dadosCadastrais.crc)
        .maybeSingle()

      if (cData) {
        contribuintesList.push({
          IdFisicoOutro: debitoId,
          EhPrincipal: 'SIM',
          DtSaida: null,
          Contribuintes: cData,
        })
      }
    }

    if (dadosCadastrais.nome && contribuintesList.length === 0) {
      contribuintesList.push({
        IdFisicoOutro: debitoId,
        EhPrincipal: 'SIM',
        DtSaida: null,
        Contribuintes: {
          CRC: dadosCadastrais.crc || debitoId,
          Nome: dadosCadastrais.nome,
          CgcCpf: dadosCadastrais.cpfCnpj,
          Telefones: dadosCadastrais.telefonesCadastrais || dadosCadastrais.telefones || null,
          Email: dadosCadastrais.emailCadastral || dadosCadastrais.email || null,
          contatos: [],
        },
      })
    }

    const totalVal = ciItem ? Number(ciItem.total_debito) : 0
    const totalPago = itemBaixas.reduce((acc, b) => acc + (Number(b.valor_pago) || 0), 0)

    setDebito({
      IdGuia: debitoId,
      carteiraItemId: ciItem?.id,
      status: totalPago >= totalVal && totalVal > 0 ? 'Quitado' : 'Aberto',
      VlrOriginal: totalVal,
      VlrJuros: 0,
      VlrMulta: 0,
      VlrCorrecao: 0,
      VlrHonorarios: 0,
      VlrTotalGuia: totalVal,
      ExercicioLancto: ciItem?.exercicio_mais_recente || 'N/I',
      Fisicos: {
        Inscricao: dadosCadastrais.inscricao || `Cad. #${debitoId}`,
        ImovelEndereco: (dadosCadastrais as any).endereco || 'N/I',
        ImovelBairro: (dadosCadastrais as any).bairro || '',
        AreaEdificada: (dadosCadastrais as any).areaEdificada || null,
        Fisico_outros: contribuintesList,
      },
      Tributos: { Descricao: ciItem?.setor_origem || 'Tributos' },
      baixas_debitos: itemBaixas,
      parcelas: [],
    })
    setLoading(false)
  }

  const handleEnriquecer = async (contrib: any) => {
    // Abrir o modal com o cliente Assertiva real integrado
    setAssertivaContrib({
      CRC: contrib.CRC,
      Nome: contrib.Nome,
      CgcCpf: contrib.CgcCpf,
      contatos: contrib.contatos || [],
    })
  }

  const handleHigienizarContribuinte = async (crc: number) => {
    setHigienizandoCrc(crc)
    try {
      const res = await higienizarContatosContribuintes([crc], 'Detalhes do Débito')
      toast.success(res.mensagem)
      loadDetails()
    } catch (e: any) {
      toast.error(e.message || 'Erro ao higienizar contatos.')
    } finally {
      setHigienizandoCrc(null)
    }
  }

  const handleOpenContatoEditor = (contrib: any) => {
    setEditorContrib({
      CRC: contrib.CRC,
      Nome: contrib.Nome,
      CgcCpf: contrib.CgcCpf,
      contatos: contrib.contatos || [],
    })
  }

  const handleSaveContact = async () => {
    if (!newContactValor || !selectedCrc) return
    setSavingContact(true)
    try {
      await supabase.from('contatos').insert({
        contribuinte_crc: selectedCrc,
        tipo: newContactTipo,
        valor: newContactValor,
      })
      toast.success('Contato adicionado com sucesso!')
      setAddContactOpen(false)
      setNewContactValor('')
      loadDetails()
    } catch (err: any) {
      toast.error('Erro ao adicionar contato', { description: err.message })
    } finally {
      setSavingContact(false)
    }
  }

  const openAddContact = (crc: number) => {
    setSelectedCrc(crc)
    setAddContactOpen(true)
  }

  const baixas = debito?.baixas_debitos || []
  const totalPago = baixas.reduce((acc: number, b: any) => acc + (b.valor_pago || 0), 0)
  const remaining = debito ? Math.max(0, debito.VlrTotalGuia - totalPago) : 0
  const canSend = debito && (debito.status === 'Aberto' || !debito.status)

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl md:max-w-2xl overflow-y-auto">
        <SheetHeader className="mb-6">
          <SheetTitle>Detalhes do Débito</SheetTitle>
          <SheetDescription>
            Informações do imóvel e dos proprietários vinculados à guia {debitoId}.
          </SheetDescription>
        </SheetHeader>

        {loading ? (
          <div className="flex justify-center p-8">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : debito ? (
          <div className="space-y-6">
            <div className="bg-slate-50 p-4 rounded-lg border border-border">
              <h3 className="font-semibold flex items-center gap-2 mb-4 text-slate-800">
                <MapPin className="w-4 h-4 text-primary" /> Dados do Imóvel
              </h3>
              <div className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <p className="text-muted-foreground text-xs">Inscrição Imobiliária</p>
                  <p className="font-medium">{debito.Fisicos?.Inscricao || 'N/I'}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Tributo</p>
                  <p className="font-medium">
                    {debito.Tributos?.Descricao || 'N/I'} ({debito.ExercicioLancto})
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-muted-foreground text-xs">Endereço</p>
                  <p className="font-medium">
                    {debito.Fisicos?.ImovelEndereco || 'N/I'}, {debito.Fisicos?.ImovelBairro || ''}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Principal</p>
                  <p className="font-medium">{formatCurrency(debito.VlrOriginal)}</p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Juros / Multa</p>
                  <p className="font-medium">
                    {formatCurrency((debito.VlrJuros || 0) + (debito.VlrMulta || 0))}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Correção / Hon.</p>
                  <p className="font-medium">
                    {formatCurrency((debito.VlrCorrecao || 0) + (debito.VlrHonorarios || 0))}
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground text-xs">Valor do Débito</p>
                  <p className="font-medium text-destructive">
                    {formatCurrency(debito.VlrTotalGuia)}
                  </p>
                </div>
                <div className="col-span-2">
                  <p className="text-muted-foreground text-xs">Área Construída</p>
                  <p className="font-medium">
                    {debito.Fisicos?.AreaEdificada ? `${debito.Fisicos.AreaEdificada} m²` : 'N/I'}
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 p-4 rounded-lg border border-border mt-6 mb-6">
              <h3 className="font-semibold flex items-center gap-2 mb-4 text-slate-800">
                <Receipt className="w-4 h-4 text-primary" /> Histórico de Pagamentos
              </h3>
              <div className="flex gap-6 mb-4 bg-white p-3 rounded-md border border-border">
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-semibold text-muted-foreground">
                    Total Pago
                  </span>
                  <span className="font-semibold text-emerald-600">
                    {formatCurrency(totalPago)}
                  </span>
                </div>
                <div className="flex flex-col">
                  <span className="text-[10px] uppercase font-semibold text-muted-foreground">
                    Saldo Devedor
                  </span>
                  <span className="font-semibold text-slate-800">{formatCurrency(remaining)}</span>
                </div>
              </div>
              {baixas.length > 0 ? (
                <div className="space-y-2">
                  {baixas.map((b: any) => (
                    <div
                      key={b.id}
                      className="flex justify-between items-center bg-white px-3 py-2 rounded border border-border text-sm"
                    >
                      <span className="text-slate-600">
                        {(() => {
                          const dateStr = b.data_pagamento || b.created_at
                          if (!dateStr) return ''
                          const [year, month, day] = dateStr.split('T')[0].split('-')
                          return `${day}/${month}/${year}`
                        })()}
                        {b.numero_parcela !== null && b.numero_parcela !== undefined
                          ? ` • Parcela ${b.numero_parcela}`
                          : ''}
                      </span>
                      <span className="font-medium text-emerald-700">
                        {formatCurrency(b.valor_pago)}
                      </span>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground italic text-center py-2">
                  Nenhum pagamento registrado.
                </p>
              )}
            </div>

            <div>
              <h3 className="font-semibold flex items-center gap-2 mb-4 text-slate-800">
                <User className="w-4 h-4 text-primary" /> Proprietários / Contribuintes
              </h3>
              <div className="space-y-4">
                {debito.Fisicos?.Fisico_outros?.map((fo: any) => {
                  const contrib = Array.isArray(fo.Contribuintes)
                    ? fo.Contribuintes[0]
                    : fo.Contribuintes
                  if (!contrib) return null
                  const contatos = Array.isArray(contrib.contatos)
                    ? contrib.contatos
                    : contrib.contatos
                      ? [contrib.contatos]
                      : []

                  return (
                    <div
                      key={fo.IdFisicoOutro}
                      className="border border-border rounded-lg p-4 bg-white shadow-sm"
                    >
                      <div className="flex justify-between items-start mb-3">
                        <div>
                          <div className="flex items-center gap-2">
                            <h4 className="font-semibold text-slate-800">{contrib.Nome}</h4>
                            {fo.EhPrincipal === 'SIM' && !fo.DtSaida && (
                              <Badge className="bg-emerald-500 hover:bg-emerald-600 text-white border-transparent text-[10px] px-1.5 py-0 h-4">
                                Principal
                              </Badge>
                            )}
                            {fo.DtSaida && (
                              <Badge
                                variant="outline"
                                className="text-[10px] px-1.5 py-0 h-4 text-muted-foreground bg-slate-100"
                              >
                                Saiu em {fo.DtSaida}
                              </Badge>
                            )}
                            {contrib.obito_provavel && (
                              <Badge
                                variant="destructive"
                                className="text-[10px] px-1.5 py-0 h-4 flex items-center gap-1"
                              >
                                <Skull className="w-3 h-3" /> Óbito
                              </Badge>
                            )}
                            {contrib.situacao_cadastral &&
                              contrib.situacao_cadastral.toLowerCase() !== 'regular' && (
                                <Badge
                                  variant="outline"
                                  className="text-[10px] px-1.5 py-0 h-4 text-amber-800 bg-amber-50 border-amber-300"
                                >
                                  {contrib.situacao_cadastral}
                                </Badge>
                              )}
                          </div>
                          <p className="text-xs text-muted-foreground mt-0.5">
                            CPF/CNPJ: {contrib.CgcCpf || 'N/I'} • CRC: {contrib.CRC}
                            {contrib.assertiva_divergencia_nome && (
                              <span className="block text-amber-700 font-medium text-[11px] mt-0.5">
                                ⚠ {contrib.assertiva_divergencia_nome}
                              </span>
                            )}
                          </p>
                        </div>
                      </div>

                      <div className="bg-slate-50 p-3 rounded border border-border mb-3">
                        <div className="flex justify-between items-center mb-2">
                          <span className="text-xs font-semibold text-slate-600 uppercase">
                            Contatos
                          </span>
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-6 text-xs text-primary px-2"
                            onClick={() => openAddContact(contrib.CRC)}
                          >
                            <Plus className="w-3 h-3 mr-1" /> Adicionar
                          </Button>
                        </div>
                        {contatos.length > 0 ? (
                          <div className="space-y-1.5">
                            {contatos.map((c: any) => (
                              <div
                                key={c.id}
                                className="flex items-center text-xs text-slate-700 bg-white p-1.5 rounded border border-border"
                              >
                                {c.tipo === 'email' ? (
                                  <Mail className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                                ) : (
                                  <Phone className="w-3.5 h-3.5 mr-2 text-muted-foreground" />
                                )}
                                <span className="flex-1 font-mono">{c.valor}</span>
                                {c.whatsapp && (
                                  <Badge
                                    variant="outline"
                                    className="text-[9px] px-1 py-0 bg-emerald-50 text-emerald-700 border-emerald-300"
                                  >
                                    Zap
                                  </Badge>
                                )}
                                {c.valido === false && (
                                  <Badge variant="destructive" className="text-[9px] px-1 py-0">
                                    Bloq.
                                  </Badge>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <p className="text-xs text-muted-foreground italic">
                            Nenhum contato enriquecido.
                          </p>
                        )}
                        {(contrib.Telefones || contrib.Email) && contatos.length === 0 && (
                          <div className="mt-2 pt-2 border-t border-border space-y-1.5">
                            <p className="text-[10px] font-semibold text-slate-500 uppercase">
                              Dados Cadastrais Antigos
                            </p>
                            {contrib.Telefones && (
                              <div className="text-xs text-slate-600">
                                <Phone className="inline w-3 h-3 mr-1" /> {contrib.Telefones}
                              </div>
                            )}
                            {contrib.Email && (
                              <div className="text-xs text-slate-600">
                                <Mail className="inline w-3 h-3 mr-1" /> {contrib.Email}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {canSend ? (
                        <div className="flex flex-wrap gap-2">
                          <DisparoManualModal
                            debitoId={debitoId!}
                            carteiraId={carteiraId}
                            carteiraItemId={debito.carteiraItemId}
                            contribuinteCrc={contrib.CRC}
                            contribuinteNome={contrib.Nome}
                            trigger={
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100 hover:text-emerald-800"
                              >
                                <MessageSquare className="w-3.5 h-3.5 mr-1.5" /> WhatsApp
                              </Button>
                            }
                            defaultTab="WhatsApp"
                          />
                          <DisparoManualModal
                            debitoId={debitoId!}
                            carteiraId={carteiraId}
                            carteiraItemId={debito.carteiraItemId}
                            contribuinteCrc={contrib.CRC}
                            contribuinteNome={contrib.Nome}
                            trigger={
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs bg-blue-50 text-blue-700 border-blue-200 hover:bg-blue-100 hover:text-blue-800"
                              >
                                <Mail className="w-3.5 h-3.5 mr-1.5" /> E-mail
                              </Button>
                            }
                            defaultTab="Email"
                          />
                          <DisparoManualModal
                            debitoId={debitoId!}
                            carteiraId={carteiraId}
                            carteiraItemId={debito.carteiraItemId}
                            contribuinteCrc={contrib.CRC}
                            contribuinteNome={contrib.Nome}
                            trigger={
                              <Button
                                variant="outline"
                                size="sm"
                                className="h-8 text-xs bg-purple-50 text-purple-700 border-purple-200 hover:bg-purple-100 hover:text-purple-800"
                              >
                                <MessageSquare className="w-3.5 h-3.5 mr-1.5" /> SMS
                              </Button>
                            }
                            defaultTab="SMS"
                          />
                          <div className="flex items-center gap-1.5 ml-auto">
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs text-slate-700 hover:bg-slate-100"
                              onClick={() => handleHigienizarContribuinte(contrib.CRC)}
                              disabled={higienizandoCrc === contrib.CRC}
                              title="Normaliza telefones e remove contatos inválidos/duplicados"
                            >
                              {higienizandoCrc === contrib.CRC ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin mr-1 text-primary" />
                              ) : (
                                <Wand2 className="w-3.5 h-3.5 mr-1 text-primary" />
                              )}
                              Higienizar
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs bg-emerald-50 text-emerald-700 border-emerald-200 hover:bg-emerald-100"
                              onClick={() => handleEnriquecer(contrib)}
                              title="Localiza novos telefones e dados via API Assertiva"
                            >
                              <Sparkles className="w-3.5 h-3.5 mr-1 text-emerald-600" />
                              Assertiva
                            </Button>
                            <Button
                              variant="outline"
                              size="sm"
                              className="h-8 text-xs text-slate-600"
                              onClick={() => handleOpenContatoEditor(contrib)}
                              title="Gerenciar contatos"
                            >
                              <Edit2 className="w-3.5 h-3.5 mr-1" />
                              Contatos
                            </Button>
                          </div>
                        </div>
                      ) : (
                        <div className="text-sm text-amber-700 bg-amber-50 border border-amber-200 p-3 rounded-md mt-2 flex items-center gap-2">
                          <AlertCircle className="w-4 h-4 shrink-0" />
                          Comunicação bloqueada: Débito com status '{debito.status}'.
                        </div>
                      )}
                    </div>
                  )
                })}
                {(!debito.Fisicos?.Fisico_outros || debito.Fisicos.Fisico_outros.length === 0) && (
                  <p className="text-sm text-muted-foreground text-center py-4">
                    Nenhum proprietário vinculado encontrado.
                  </p>
                )}
              </div>
            </div>
          </div>
        ) : (
          <p>Débito não encontrado.</p>
        )}
      </SheetContent>

      <Dialog open={addContactOpen} onOpenChange={setAddContactOpen}>
        <DialogContent className="sm:max-w-[425px]">
          <DialogHeader>
            <DialogTitle>Adicionar Contato</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Tipo de Contato</Label>
              <Select value={newContactTipo} onValueChange={setNewContactTipo}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="telefone_celular">Telefone Celular</SelectItem>
                  <SelectItem value="telefone_fixo">Telefone Fixo</SelectItem>
                  <SelectItem value="email">E-mail</SelectItem>
                  <SelectItem value="celular_conjuge">Celular Cônjuge</SelectItem>
                  <SelectItem value="celular_pai">Celular Pai</SelectItem>
                  <SelectItem value="celular_mae">Celular Mãe</SelectItem>
                  <SelectItem value="celular_filho">Celular Filho(a)</SelectItem>
                  <SelectItem value="celular_irmao">Celular Irmão/Irmã</SelectItem>
                  <SelectItem value="celular_socio">Celular Sócio</SelectItem>
                  <SelectItem value="outro">Outro</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Valor</Label>
              <Input
                placeholder={newContactTipo === 'email' ? 'exemplo@email.com' : '(11) 99999-9999'}
                value={newContactValor}
                onChange={(e) => setNewContactValor(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setAddContactOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleSaveContact} disabled={savingContact || !newContactValor}>
              {savingContact ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
              Salvar Contato
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editor de Contatos completo */}
      {editorContrib && (
        <ContatoEditor
          contribuinte={editorContrib}
          onClose={() => setEditorContrib(null)}
          onSaved={() => {
            setEditorContrib(null)
            loadDetails()
          }}
          origemAudit="Detalhes do Débito"
        />
      )}

      {/* Modal de Enriquecimento Assertiva */}
      {assertivaContrib && (
        <EnriquecerAssertivaModal
          open={!!assertivaContrib}
          onOpenChange={(o) => !o && setAssertivaContrib(null)}
          contribuinte={assertivaContrib}
          onSuccess={() => {
            setAssertivaContrib(null)
            loadDetails()
          }}
        />
      )}
    </Sheet>
  )
}
