import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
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
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import {
  Plus,
  Trash2,
  Loader2,
  Sparkles,
  Wand2,
  Coins,
  AlertTriangle,
  Skull,
  CheckCircle2,
  PhoneCall,
} from 'lucide-react'
import {
  addContato,
  deleteContato,
  logHigienizacao,
  consultarMaisTelefonesManual,
  type ContribuinteWithContatos,
} from '@/services/contribuintes'
import { formatContactLabel } from '@/lib/parse-contacts'
import { useToast } from '@/hooks/use-toast'
import { higienizarContatosContribuintes } from '@/services/higienizacao'
import { EnriquecerAssertivaModal } from './EnriquecerAssertivaModal'

interface ContatoEditorProps {
  contribuinte: ContribuinteWithContatos | null
  onClose: () => void
  onSaved: () => void
  logDeletions?: boolean
  origemAudit?: string
}

export function ContatoEditor({
  contribuinte,
  onClose,
  onSaved,
  logDeletions = false,
  origemAudit = 'Carteira',
}: ContatoEditorProps) {
  const { toast } = useToast()
  const [newTipo, setNewTipo] = useState('telefone_celular')
  const [newValor, setNewValor] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [higienizando, setHigienizando] = useState(false)
  const [assertivaOpen, setAssertivaOpen] = useState(false)
  const [runningMaisTels, setRunningMaisTels] = useState(false)

  if (!contribuinte) return null
  const contatos = contribuinte.contatos || []

  // Alertas cadastrais (Regra 4)
  const temDivergencia = Boolean(contribuinte.assertiva_divergencia_nome)
  const temObito = Boolean(contribuinte.obito_provavel)
  const situacaoCad = contribuinte.situacao_cadastral
  const hasProtocolo = Boolean(contribuinte.assertiva_ultimo_protocolo)

  const handleMaisTelefonesDireto = async () => {
    const doc = (contribuinte.CgcCpf || '').replace(/\D/g, '')
    const proto = contribuinte.assertiva_ultimo_protocolo
    if (!doc || !proto) {
      toast({
        title: 'Protocolo ausente',
        description: 'Faça primeiro o enriquecimento Assertiva (Localize) para obter o protocolo.',
        variant: 'destructive',
      })
      return
    }

    setRunningMaisTels(true)
    try {
      const resp = await consultarMaisTelefonesManual({
        crc: contribuinte.CRC,
        documento: doc,
        protocolo: proto,
        nome: contribuinte.Nome,
      })

      if (!resp.sucesso) {
        throw new Error(resp.error || 'Falha na consulta MaisTelefones')
      }

      const gravados = resp.gravados || { novosTelefones: [], novosEmails: [] }
      toast({
        title: 'MaisTelefones concluído',
        description: `${gravados.novosTelefones.length} novos telefones gravados com origem Assertiva - MaisTelefones.`,
      })
      onSaved()
    } catch (e: any) {
      toast({
        title: 'Erro em MaisTelefones',
        description: e.message || 'Falha ao consultar.',
        variant: 'destructive',
      })
    } finally {
      setRunningMaisTels(false)
    }
  }

  const handleHigienizarIndividual = async () => {
    setHigienizando(true)
    try {
      const res = await higienizarContatosContribuintes([contribuinte.CRC], origemAudit)
      toast({
        title: 'Higienização concluída',
        description: res.mensagem,
      })
      onSaved()
    } catch (e: any) {
      toast({
        title: 'Erro na higienização',
        description: e.message || 'Falha ao higienizar contatos.',
        variant: 'destructive',
      })
    } finally {
      setHigienizando(false)
    }
  }

  const handleAdd = async () => {
    if (!newValor.trim()) return
    setSaving(true)
    const { error } = await addContato(contribuinte.CRC, newTipo, newValor.trim())
    if (error) {
      toast({ title: 'Erro', description: 'Falha ao adicionar contato.', variant: 'destructive' })
    } else {
      toast({ title: 'Sucesso', description: 'Contato adicionado.' })
      setNewValor('')
      onSaved()
    }
    setSaving(false)
  }

  const handleDelete = async (id: string, valor: string, tipo: string) => {
    setDeletingId(id)
    const { error } = await deleteContato(id)
    if (error) {
      toast({ title: 'Erro', description: 'Falha ao remover contato.', variant: 'destructive' })
    } else {
      if (logDeletions) {
        const { data: userData } = await supabase.auth.getUser()
        await logHigienizacao(
          contribuinte.CRC,
          'contato_removido',
          {
            contato_id: id,
            contato_valor: valor,
            contato_tipo: tipo,
            reason: 'Marcado como inválido',
          },
          userData?.user?.id,
        )
      }
      toast({ title: 'Sucesso', description: 'Contato removido.' })
      onSaved()
    }
    setDeletingId(null)
  }

  return (
    <Dialog open={!!contribuinte} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Contatos — {contribuinte.Nome || 'Sem nome'}</DialogTitle>
          <DialogDescription>
            CRC: {contribuinte.CRC} • CPF/CNPJ: {contribuinte.CgcCpf || 'N/I'}
            {contribuinte.assertiva_consultado_em && (
              <span className="block text-[11px] text-muted-foreground mt-0.5">
                Assertiva consultada em:{' '}
                {new Date(contribuinte.assertiva_consultado_em).toLocaleDateString('pt-BR')}
              </span>
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Alertas cadastrais Assertiva (Regra 4) */}
        {(temDivergencia ||
          temObito ||
          (situacaoCad && situacaoCad.toLowerCase() !== 'regular')) && (
          <div className="p-2.5 bg-amber-50 border border-amber-300 rounded-md text-xs space-y-1 text-amber-900">
            <div className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              Alerta Cadastral Assertiva:
            </div>
            {temObito && (
              <div className="flex items-center gap-1.5 text-rose-700 font-bold">
                <Skull className="w-3.5 h-3.5" />
                Óbito Provável registrado na base oficial!
              </div>
            )}
            {situacaoCad && (
              <div>
                Situação Cadastral: <strong className="font-semibold">{situacaoCad}</strong>
              </div>
            )}
            {temDivergencia && (
              <div className="text-amber-800">{contribuinte.assertiva_divergencia_nome}</div>
            )}
          </div>
        )}

        {/* Ação Manual MaisTelefones (Regra 1 e 3) com aviso de custo */}
        {hasProtocolo && (
          <div className="p-2 bg-slate-50 border border-slate-200 rounded-md text-xs flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-slate-700">
              <Coins className="w-3.5 h-3.5 text-amber-600 shrink-0" />
              <span>MaisTelefones disponível (tarifa adicional)</span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleMaisTelefonesDireto}
              disabled={runningMaisTels}
              className="h-7 text-xs border-amber-300 text-amber-900 bg-amber-50/50 hover:bg-amber-100"
              title="Ação manual: busca telefones adicionais com cobrança extra"
            >
              {runningMaisTels ? (
                <Loader2 className="w-3 h-3 animate-spin mr-1" />
              ) : (
                <Coins className="w-3 h-3 text-amber-600 mr-1" />
              )}
              MaisTelefones
            </Button>
          </div>
        )}

        <div className="space-y-2 max-h-[300px] overflow-y-auto">
          {contatos.length === 0 ? (
            <p className="text-sm text-muted-foreground italic py-4 text-center">
              Nenhum contato cadastrado.
            </p>
          ) : (
            contatos.map((ct) => (
              <div
                key={ct.id}
                className="flex items-center gap-2 p-2 rounded-md bg-slate-50 border"
              >
                <Badge variant="outline" className="text-[10px] whitespace-nowrap">
                  {formatContactLabel(ct.tipo)}
                </Badge>
                <span className="text-sm flex-1 truncate">
                  {ct.valor}
                  {ct.operadora && (
                    <span className="text-[10px] text-muted-foreground ml-1.5">
                      ({ct.operadora})
                    </span>
                  )}
                </span>
                {ct.whatsapp && (
                  <Badge
                    variant="outline"
                    className="text-[9px] bg-emerald-50 text-emerald-700 border-emerald-300"
                  >
                    WhatsApp
                  </Badge>
                )}
                {ct.tipo_vinculo === 'Terceiro' && (
                  <Badge variant="outline" className="text-[9px] bg-slate-100 text-slate-700">
                    Terceiro
                  </Badge>
                )}
                {ct.valido === false && (
                  <Badge variant="destructive" className="text-[9px]">
                    Bloqueado
                  </Badge>
                )}
                {ct.origem && ct.origem.includes('Assertiva') && (
                  <Badge variant="secondary" className="text-[9px]">
                    {ct.origem.includes('MaisTelefones') ? 'MaisTel' : 'Assertiva'}
                  </Badge>
                )}
                {ct.principal && (
                  <Badge variant="default" className="text-[9px]">
                    Principal
                  </Badge>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => handleDelete(ct.id, ct.valor, ct.tipo)}
                  disabled={deletingId === ct.id}
                >
                  {deletingId === ct.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5 text-destructive" />
                  )}
                </Button>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-2 pt-2 border-t">
          <Input
            value={newValor}
            onChange={(e) => setNewValor(e.target.value)}
            placeholder={newTipo === 'email' ? 'email@exemplo.com' : '(00) 00000-0000'}
            className="flex-1"
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          />
          <Select value={newTipo} onValueChange={setNewTipo}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="telefone_celular">Celular</SelectItem>
              <SelectItem value="telefone_fixo">Fixo</SelectItem>
              <SelectItem value="email">E-mail</SelectItem>
              <SelectItem value="outro">Outro</SelectItem>
            </SelectContent>
          </Select>
          <Button size="icon" onClick={handleAdd} disabled={saving || !newValor.trim()}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          </Button>
        </div>

        <div className="flex items-center justify-between pt-3 border-t">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={handleHigienizarIndividual}
              disabled={higienizando}
              className="text-xs"
              title="Valida telefones, remove duplicados e normaliza contatos"
            >
              {higienizando ? (
                <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5 mr-1 text-primary" />
              )}
              Higienizar
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setAssertivaOpen(true)}
              className="text-xs bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100"
              title="Localiza telefones e contatos adicionais via Assertiva"
            >
              <Sparkles className="w-3.5 h-3.5 mr-1 text-emerald-600" />
              Enriquecer Assertiva
            </Button>
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={onClose}>
              Fechar
            </Button>
          </DialogFooter>
        </div>

        {/* Modal de Enriquecimento Assertiva para este contribuinte */}
        {assertivaOpen && (
          <EnriquecerAssertivaModal
            open={assertivaOpen}
            onOpenChange={setAssertivaOpen}
            contribuinte={contribuinte}
            onSuccess={() => {
              setAssertivaOpen(false)
              onSaved()
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  )
}
