import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import { Checkbox } from '@/components/ui/checkbox'
import { supabase } from '@/lib/supabase/client'
import { useAuth } from '@/hooks/use-auth'
import {
  CarteiraDebitoItem,
  CarteiraDebitoFiltros,
  criarCarteiraDeConsulta,
} from '@/services/tributario'
import { Loader2, Briefcase, ExternalLink, CheckCircle2, AlertCircle, Users, X } from 'lucide-react'
import { toast } from 'sonner'
import { useNavigate } from 'react-router-dom'

interface GerarCarteiraModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  selectedItens: CarteiraDebitoItem[]
  filtros: CarteiraDebitoFiltros
  onSuccess?: (carteiraId: string) => void
}

export function GerarCarteiraModal({
  open,
  onOpenChange,
  selectedItens,
  filtros,
  onSuccess,
}: GerarCarteiraModalProps) {
  const navigate = useNavigate()
  const { user, canManageWallets, isOperador } = useAuth()
  const [nome, setNome] = useState('')
  const [usuariosDisponiveis, setUsuariosDisponiveis] = useState<
    { id: string; nome: string; role: string }[]
  >([])
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([])
  const [saving, setSaving] = useState(false)
  const [createdCarteiraId, setCreatedCarteiraId] = useState<string | null>(null)

  // Suggest default wallet name and load users
  useEffect(() => {
    if (open) {
      const dateStr = new Date().toLocaleDateString('pt-BR')
      const setorNome =
        filtros.setorOrigem === 'Imobiliario'
          ? 'IPTU'
          : filtros.setorOrigem === 'Mobiliario'
            ? 'ISS/Taxas'
            : 'Contribuintes'
      setNome(`Carteira ${setorNome} - ${dateStr}`)
      setCreatedCarteiraId(null)

      // Fetch all active users (Operadores, Gerentes, Administradores)
      supabase
        .from('perfis')
        .select('id, nome, role')
        .eq('ativo', true)
        .order('nome')
        .then(({ data }) => {
          const list = data || []
          setUsuariosDisponiveis(list)
          // Incluir o usuário criador por padrão
          if (user?.id) {
            setSelectedUserIds((prev) => (prev.includes(user.id) ? prev : [...prev, user.id]))
          }
        })
    }
  }, [open, filtros.setorOrigem, user?.id])

  const totalCadastros = selectedItens.length
  const totalValor = selectedItens.reduce((acc, it) => acc + (Number(it.TotalDebito) || 0), 0)
  const totalParcelas = selectedItens.reduce((acc, it) => acc + (Number(it.QtdParcelas) || 0), 0)

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  const toggleUserSelection = (userId: string) => {
    setSelectedUserIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId],
    )
  }

  const handleSalvar = async () => {
    if (!canManageWallets) {
      toast.error('Operadores não têm permissão para gerar carteiras.')
      return
    }

    if (!nome.trim()) {
      toast.error('Informe um nome para a carteira de cobrança.')
      return
    }

    if (totalCadastros === 0) {
      toast.error('Nenhum cadastro selecionado.')
      return
    }

    setSaving(true)
    try {
      const { data: userRes } = await supabase.auth.getUser()
      const currentUserId = userRes?.user?.id || user?.id || null

      // Garantir que criador esteja na lista de responsáveis
      const allResponsaveisIds = Array.from(
        new Set([...selectedUserIds, ...(currentUserId ? [currentUserId] : [])]),
      )

      // Montar texto de responsáveis para compatibilidade com carteiras.responsavel
      const nomesResponsaveis = usuariosDisponiveis
        .filter((u) => allResponsaveisIds.includes(u.id))
        .map((u) => u.nome)
      const responsavelText = nomesResponsaveis.length > 0 ? nomesResponsaveis.join(', ') : null

      const res = await criarCarteiraDeConsulta({
        nome: nome.trim(),
        responsavel: responsavelText,
        filtrosOrigem: filtros,
        itens: selectedItens,
        userId: currentUserId,
        responsaveisIds: allResponsaveisIds,
      })

      if (!res.success || !res.carteiraId) {
        throw new Error(res.error || 'Falha ao persistir a carteira no banco.')
      }

      setCreatedCarteiraId(res.carteiraId)
      toast.success('Carteira de cobrança gerada com sucesso!', {
        description: `${res.totalItens} cadastros incluídos totalizando ${formatCurrency(res.totalValor || 0)}.`,
      })

      if (onSuccess) {
        onSuccess(res.carteiraId)
      }
    } catch (err: any) {
      toast.error('Erro ao gerar carteira', { description: err.message })
    } finally {
      setSaving(false)
    }
  }

  const handleIrParaCarteira = () => {
    if (createdCarteiraId) {
      onOpenChange(false)
      navigate(`/wallets/${createdCarteiraId}`)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[540px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-xl">
            <Briefcase className="w-5 h-5 text-primary" />
            Gerar Carteira de Cobrança
          </DialogTitle>
          <DialogDescription>
            Crie uma carteira de cobrança dedicada com os cadastros selecionados na consulta da API
            tributária.
          </DialogDescription>
        </DialogHeader>

        {createdCarteiraId ? (
          <div className="py-6 space-y-4 text-center">
            <div className="w-12 h-12 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
              <CheckCircle2 className="w-7 h-7" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-slate-900">Carteira criada com sucesso!</h3>
              <p className="text-sm text-muted-foreground mt-1">
                Foram vinculados <strong>{totalCadastros}</strong> cadastros com valor total de{' '}
                <strong className="text-emerald-700 font-mono">{formatCurrency(totalValor)}</strong>
                .
              </p>
            </div>

            <div className="p-3 bg-slate-50 border rounded-lg text-xs text-left space-y-1">
              <div>
                <span className="text-muted-foreground">Nome:</span>{' '}
                <strong className="text-slate-800">{nome}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Setor de Origem:</span>{' '}
                <strong className="text-slate-800">{filtros.setorOrigem}</strong>
              </div>
              <div>
                <span className="text-muted-foreground">Responsáveis:</span>{' '}
                <strong className="text-slate-800">
                  {usuariosDisponiveis
                    .filter((u) => selectedUserIds.includes(u.id))
                    .map((u) => u.nome)
                    .join(', ') || 'Não atribuído'}
                </strong>
              </div>
            </div>

            <div className="flex justify-center gap-3 pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Fechar
              </Button>
              <Button onClick={handleIrParaCarteira} className="gap-2 bg-primary">
                <ExternalLink className="w-4 h-4" />
                Abrir Carteira Criada
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-5 py-2">
            {/* Card de Resumo da Seleção */}
            <div className="p-3 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">
                Resumo dos Cadastros Selecionados
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                <div className="bg-white p-2 rounded border">
                  <div className="text-xs text-muted-foreground">Cadastros</div>
                  <div className="text-lg font-bold text-slate-900">{totalCadastros}</div>
                </div>
                <div className="bg-white p-2 rounded border">
                  <div className="text-xs text-muted-foreground">Valor Total</div>
                  <div
                    className="text-sm font-bold text-emerald-700 font-mono truncate"
                    title={formatCurrency(totalValor)}
                  >
                    {formatCurrency(totalValor)}
                  </div>
                </div>
                <div className="bg-white p-2 rounded border">
                  <div className="text-xs text-muted-foreground">Parcelas</div>
                  <div className="text-lg font-bold text-blue-600">{totalParcelas}</div>
                </div>
              </div>

              <div className="flex flex-wrap gap-1 pt-1 text-[11px] text-muted-foreground">
                <Badge variant="outline" className="text-[10px] bg-white">
                  Setor: {filtros.setorOrigem}
                </Badge>
                {filtros.exercicios && filtros.exercicios.length > 0 && (
                  <Badge variant="outline" className="text-[10px] bg-white">
                    Exercícios: {filtros.exercicios.join(', ')}
                  </Badge>
                )}
                {filtros.situacoes && filtros.situacoes.length > 0 && (
                  <Badge variant="outline" className="text-[10px] bg-white">
                    Situações: {filtros.situacoes.join(', ')}
                  </Badge>
                )}
              </div>
            </div>

            {/* Nome da Carteira */}
            <div className="space-y-1.5">
              <Label htmlFor="nome-carteira" className="text-xs font-semibold">
                Nome da Carteira *
              </Label>
              <Input
                id="nome-carteira"
                value={nome}
                onChange={(e) => setNome(e.target.value)}
                placeholder="Ex: Refis IPTU 2026 - Grandes Devedores"
              />
            </div>

            {/* Responsáveis - Multi-seleção com chips e checklist */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label className="text-xs font-semibold flex items-center gap-1.5">
                  <Users className="w-3.5 h-3.5 text-primary" />
                  Responsáveis pela Carteira (Múltiplos)
                </Label>
                <span className="text-[11px] text-muted-foreground">
                  {selectedUserIds.length} selecionado(s)
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                Todos os usuários selecionados terão acesso para trabalhar nesta carteira. Você
                (criador) já está incluído automaticamente.
              </p>

              {/* Chips dos selecionados */}
              {selectedUserIds.length > 0 && (
                <div className="flex flex-wrap gap-1.5 p-2 bg-slate-100/70 border rounded-md min-h-[38px] items-center">
                  {usuariosDisponiveis
                    .filter((u) => selectedUserIds.includes(u.id))
                    .map((u) => {
                      const isCreator = u.id === user?.id
                      return (
                        <span
                          key={u.id}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs bg-white border border-slate-300 text-slate-800 shadow-xs"
                        >
                          <span className="font-medium">{u.nome}</span>
                          <span className="text-[10px] text-muted-foreground">({u.role})</span>
                          {!isCreator && (
                            <button
                              type="button"
                              onClick={() => toggleUserSelection(u.id)}
                              className="text-slate-400 hover:text-slate-700 ml-0.5 rounded-full"
                              title={`Remover ${u.nome}`}
                            >
                              <X className="w-3 h-3" />
                            </button>
                          )}
                        </span>
                      )
                    })}
                </div>
              )}

              <div className="max-h-36 overflow-y-auto border rounded-md p-2 space-y-1.5 bg-slate-50/50">
                {usuariosDisponiveis.map((u) => {
                  const isChecked = selectedUserIds.includes(u.id)
                  const isCreator = u.id === user?.id
                  return (
                    <label
                      key={u.id}
                      className="flex items-center justify-between p-1.5 rounded hover:bg-slate-100 cursor-pointer text-xs"
                    >
                      <div className="flex items-center gap-2">
                        <Checkbox
                          checked={isChecked}
                          disabled={isCreator}
                          onCheckedChange={() => {
                            if (!isCreator) toggleUserSelection(u.id)
                          }}
                        />
                        <span className="font-medium text-slate-800">{u.nome}</span>
                        {isCreator && (
                          <Badge
                            variant="secondary"
                            className="text-[10px] py-0 px-1 bg-primary/10 text-primary"
                          >
                            Criador (Você)
                          </Badge>
                        )}
                      </div>
                      <Badge variant="outline" className="text-[10px]">
                        {u.role}
                      </Badge>
                    </label>
                  )
                })}
              </div>
            </div>

            {isOperador && (
              <div className="flex items-center gap-2 p-3 bg-amber-50 border border-amber-200 rounded text-amber-800 text-xs">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>
                  Usuários com perfil de Operador não podem gerar carteiras. Apenas Gerentes e
                  Administradores.
                </span>
              </div>
            )}

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                Cancelar
              </Button>
              <Button
                onClick={handleSalvar}
                disabled={saving || totalCadastros === 0 || !canManageWallets}
                className="gap-2 bg-primary"
              >
                {saving ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Salvando Carteira...
                  </>
                ) : (
                  <>
                    <Briefcase className="w-4 h-4" />
                    Confirmar e Gerar Carteira
                  </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
