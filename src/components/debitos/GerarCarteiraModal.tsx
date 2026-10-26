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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { supabase } from '@/lib/supabase/client'
import {
  CarteiraDebitoItem,
  CarteiraDebitoFiltros,
  criarCarteiraDeConsulta,
} from '@/services/tributario'
import { Loader2, Briefcase, ExternalLink, CheckCircle2 } from 'lucide-react'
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
  const [nome, setNome] = useState('')
  const [responsavel, setResponsavel] = useState<string>('none')
  const [operadores, setOperadores] = useState<{ id: string; nome: string }[]>([])
  const [saving, setSaving] = useState(false)
  const [createdCarteiraId, setCreatedCarteiraId] = useState<string | null>(null)

  // Suggest default wallet name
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

      // Fetch operators
      supabase
        .from('perfis')
        .select('id, nome')
        .eq('role', 'Operador')
        .order('nome')
        .then(({ data }) => setOperadores(data || []))
    }
  }, [open, filtros.setorOrigem])

  const totalCadastros = selectedItens.length
  const totalValor = selectedItens.reduce((acc, it) => acc + (Number(it.TotalDebito) || 0), 0)
  const totalParcelas = selectedItens.reduce((acc, it) => acc + (Number(it.QtdParcelas) || 0), 0)

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  const handleSalvar = async () => {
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

      const res = await criarCarteiraDeConsulta({
        nome: nome.trim(),
        responsavel: responsavel === 'none' ? null : responsavel,
        filtrosOrigem: filtros,
        itens: selectedItens,
        userId: userRes?.user?.id || null,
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
                <span className="text-muted-foreground">Responsável:</span>{' '}
                <strong className="text-slate-800">
                  {responsavel === 'none' ? 'Não atribuído' : responsavel}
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

            {/* Responsável */}
            <div className="space-y-1.5">
              <Label htmlFor="responsavel-carteira" className="text-xs font-semibold">
                Operador Responsável (opcional)
              </Label>
              <Select value={responsavel} onValueChange={setResponsavel}>
                <SelectTrigger id="responsavel-carteira">
                  <SelectValue placeholder="Selecione um operador..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Não atribuído</SelectItem>
                  {operadores.map((op) => (
                    <SelectItem key={op.id} value={op.nome}>
                      {op.nome}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <DialogFooter className="pt-2">
              <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
                Cancelar
              </Button>
              <Button
                onClick={handleSalvar}
                disabled={saving || totalCadastros === 0}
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
