import { useEffect, useState, useCallback, useMemo } from 'react'
import { useParams, Link, useNavigate } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { GridPaginationSelection } from '@/components/GridPaginationSelection'
import {
  ArrowLeft,
  Loader2,
  Send,
  Edit,
  Trash2,
  SlidersHorizontal,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ArrowUp,
  ArrowDown,
  Eye,
  GitCommitHorizontal,
  ShieldAlert,
} from 'lucide-react'
import { useAuth } from '@/hooks/use-auth'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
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
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
  SheetTrigger,
} from '@/components/ui/sheet'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { DisparoLoteModal } from '@/components/DisparoLoteModal'
import { WalletDisparosTabs } from '@/components/WalletDisparosTabs'
import { DebitDetailsSheet } from '@/components/DebitDetailsSheet'
import { TimelineModal } from '@/components/TimelineModal'
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card'
import { DetalhesCadastraisSheet } from '@/components/DetalhesCadastraisSheet'
import { higienizarContatosContribuintes } from '@/services/higienizacao'
import {
  resolverDadosCadastrais,
  resolverContribuintePorCrc,
  resolverImovelPorIdFisico,
} from '@/services/reconexao-tributaria'
import { toast } from 'sonner'
import { cn } from '@/lib/utils'
import { Wand2, Building, UserCheck, RefreshCw, Sparkles } from 'lucide-react'
import { BackfillCadastralModal } from '@/components/BackfillCadastralModal'
import { EnriquecerAssertivaModal } from '@/components/EnriquecerAssertivaModal'
import { checkAssertivaConfig } from '@/services/contribuintes'

export default function WalletDetails() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { user, isOperador, canManageWallets } = useAuth()

  const [carteira, setCarteira] = useState<any>(null)
  const [debitos, setDebitos] = useState<any[]>([])
  const [operadores, setOperadores] = useState<any[]>([])
  const [selectedDebitos, setSelectedDebitos] = useState<number[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedDebitId, setSelectedDebitId] = useState<number | null>(null)
  const [accessDenied, setAccessDenied] = useState(false)

  // Painel lateral de Detalhes Cadastrais (Imóvel / Contribuinte)
  const [detalhesCadastraisOpen, setDetalhesCadastraisOpen] = useState(false)
  const [detalhesContribuinte, setDetalhesContribuinte] = useState<any>(null)
  const [detalhesImovel, setDetalhesImovel] = useState<any>(null)
  const [detalhesDebitosProprios, setDetalhesDebitosProprios] = useState<any[]>([])
  const [detalhesDebitosImovel, setDetalhesDebitosImovel] = useState<any[]>([])
  const [higienizandoLote, setHigienizandoLote] = useState(false)

  // Modais de Backfill e Assertiva
  const [backfillModalOpen, setBackfillModalOpen] = useState(false)
  const [itensParaBackfill, setItensParaBackfill] = useState<any[]>([])
  const [assertivaModalOpen, setAssertivaModalOpen] = useState(false)
  const [contribuintesParaAssertiva, setContribuintesParaAssertiva] = useState<any[]>([])

  // Filters State
  const [statusFilter, setStatusFilter] = useState<string | null>(null)
  const [walletFiltersOpen, setWalletFiltersOpen] = useState(false)
  const [filters, setFilters] = useState({
    idGuia: '',
    idGuiaExclude: false,
    idFisico: '',
    idFisicoExclude: false,
    exercicio: '',
    exercicioExclude: false,
    tributo: '',
    tributoExclude: false,
    inscricao: '',
    inscricaoExclude: false,
    contribuinte: '',
    contribuinteExclude: false,
    cpfCnpj: '',
    cpfCnpjExclude: false,
    valorMin: '',
    valorMax: '',
    titularAtivoUnico: false,
  })

  // Pagination State
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(20)

  // Sorting State
  const [sortConfig, setSortConfig] = useState<{ key: string; direction: 'asc' | 'desc' } | null>(
    null,
  )

  // Timeline State
  const [timelineDebitoId, setTimelineDebitoId] = useState<number | null>(null)

  // Edit / Delete State
  const [editModalOpen, setEditModalOpen] = useState(false)
  const [deleteModalOpen, setDeleteModalOpen] = useState(false)
  const [editData, setEditData] = useState({ nome: '', responsavel: '', status: '' })
  const [processing, setProcessing] = useState(false)

  const loadData = useCallback(async () => {
    if (!id) return
    setLoading(true)

    const { data: cartData } = await supabase.from('carteiras').select('*').eq('id', id).single()
    setCarteira(cartData)

    // Validar se Operador tem permissão para acessar esta carteira
    if (cartData && isOperador && !canManageWallets && user?.id) {
      // Checar se o operador é criador ou consta em carteira_usuarios
      const isCreator = cartData.user_id === user.id
      let isAssigned = false

      if (!isCreator) {
        const { data: cuCheck } = await (supabase as any)
          .from('carteira_usuarios')
          .select('user_id')
          .eq('carteira_id', id)
          .eq('user_id', user.id)
          .maybeSingle()
        if (cuCheck) {
          isAssigned = true
        }
      }

      if (!isCreator && !isAssigned) {
        setAccessDenied(true)
        setLoading(false)
        return
      }
    }

    setAccessDenied(false)

    if (cartData) {
      setEditData({
        nome: cartData.nome,
        responsavel: cartData.responsavel || '',
        status: cartData.status,
      })
    }

    const { data: opData } = await supabase
      .from('perfis')
      .select('id, nome')
      .eq('role', 'Operador')
      .order('nome')
    if (opData) setOperadores(opData)

    // Carregar itens diretamente da tabela carteira_itens
    const { data: carteiraItens } = await (supabase as any)
      .from('carteira_itens')
      .select('*')
      .eq('carteira_id', id!)

    if (carteiraItens && (carteiraItens as any[]).length > 0) {
      const cItens = carteiraItens as any[]
      const itemIds = cItens.map((ci) => ci.id)

      // Carregar baixas registradas para esses itens
      const { data: baixas } = await (supabase as any)
        .from('baixas_carteira_itens')
        .select('*')
        .in('carteira_item_id', itemIds)

      const baixasPorItem = new Map<string, any[]>()
      if (baixas) {
        baixas.forEach((b: any) => {
          const arr = baixasPorItem.get(b.carteira_item_id) || []
          arr.push(b)
          baixasPorItem.set(b.carteira_item_id, arr)
        })
      }

      // Mapear itens imediatamente para exibição rápida
      const mappedFromItens = cItens.map((ci) => {
        const itemBaixas = baixasPorItem.get(ci.id) || []
        const totalPago = itemBaixas.reduce(
          (acc: number, b: any) => acc + (Number(b.valor_pago) || 0),
          0,
        )
        const valorTotal = Number(ci.total_debito) || 0
        let status = 'Em Aberto'
        if (totalPago >= valorTotal && valorTotal > 0) {
          status = 'Quitado'
        } else if (itemBaixas.length > 0) {
          status = 'Parcelado'
        }

        return {
          debito_id: Number(ci.id_origem),
          itemId: ci.id,
          idOrigem: Number(ci.id_origem),
          setorOrigem: String(ci.setor_origem || 'Imobiliario'),
          apenasTitularAtivoUnico: true,
          valor: valorTotal,
          totalPago,
          qBaixas: itemBaixas.length,
          rawStatus: status,
          labelStatus: status,
          inscricao: `${ci.setor_origem || 'Cad.'} #${ci.id_origem}`,
          crc:
            ci.setor_origem === 'Contribuinte' || ci.setor_origem === 'Contribuintes'
              ? Number(ci.id_origem)
              : null,
          nome: `Carregando dados (#${ci.id_origem})...`,
          cpfCnpj: '---',
          exercicio: ci.exercicio_mais_recente
            ? `${ci.exercicio_mais_antigo || ci.exercicio_mais_recente} a ${ci.exercicio_mais_recente}`
            : 'N/I',
          idFisico: String(ci.id_origem),
          tributo: ci.setor_origem || 'Tributos',
        }
      })
      setDebitos(mappedFromItens)
      setLoading(false)

      // Resolver em background nomes/CPFs/Inscrições reais via queries tributárias
      setTimeout(async () => {
        try {
          const resolvedMap = new Map<string, any>()
          for (const item of cItens) {
            const key = `${item.setor_origem}:${item.id_origem}`
            if (!resolvedMap.has(key)) {
              const info = await resolverDadosCadastrais(item.setor_origem, Number(item.id_origem))
              resolvedMap.set(key, info)
            }
          }

          setDebitos((current) =>
            current.map((d) => {
              const key = `${d.setorOrigem}:${d.idOrigem}`
              const resolved = resolvedMap.get(key)
              if (resolved) {
                return {
                  ...d,
                  nome: resolved.nome || d.nome,
                  cpfCnpj: resolved.cpfCnpj || d.cpfCnpj,
                  inscricao: resolved.inscricao || d.inscricao,
                  crc: resolved.crc || d.crc,
                }
              }
              return d
            }),
          )
        } catch (e) {
          console.warn('Erro ao resolver itens em background:', e)
        }
      }, 50)

      return
    }

    setDebitos([])
    setLoading(false)
  }, [id])

  useEffect(() => {
    loadData()
  }, [loadData])

  useEffect(() => {
    setPage(1)
  }, [filters, statusFilter])

  const filteredDebitos = useMemo(() => {
    let result = debitos.filter((d) => {
      if (statusFilter) {
        if (d.labelStatus !== statusFilter) return false
      }

      if (filters.titularAtivoUnico && !d.apenasTitularAtivoUnico) return false

      if (filters.idGuia) {
        const match = String(d.debito_id) === filters.idGuia
        if (filters.idGuiaExclude ? match : !match) return false
      }
      if (filters.idFisico) {
        const match = String(d.idFisico) === filters.idFisico
        if (filters.idFisicoExclude ? match : !match) return false
      }
      if (filters.exercicio) {
        const match = String(d.exercicio) === filters.exercicio
        if (filters.exercicioExclude ? match : !match) return false
      }
      if (filters.tributo) {
        const match = d.tributo.toLowerCase().includes(filters.tributo.toLowerCase())
        if (filters.tributoExclude ? match : !match) return false
      }
      if (filters.inscricao) {
        const match = d.inscricao.toLowerCase().includes(filters.inscricao.toLowerCase())
        if (filters.inscricaoExclude ? match : !match) return false
      }
      if (filters.contribuinte) {
        const match = d.nome.toLowerCase().includes(filters.contribuinte.toLowerCase())
        if (filters.contribuinteExclude ? match : !match) return false
      }
      if (filters.cpfCnpj) {
        const cleanTarget = String(filters.cpfCnpj).replace(/\D/g, '')
        const cleanSource = String(d.cpfCnpj).replace(/\D/g, '')
        if (cleanTarget) {
          const match = cleanSource.includes(cleanTarget)
          if (filters.cpfCnpjExclude ? match : !match) return false
        }
      }
      if (filters.valorMin) {
        if (d.valor < Number(filters.valorMin)) return false
      }
      if (filters.valorMax) {
        if (d.valor > Number(filters.valorMax)) return false
      }
      return true
    })

    if (sortConfig) {
      result = result.sort((a, b) => {
        const aVal = a[sortConfig.key]
        const bVal = b[sortConfig.key]

        if (typeof aVal === 'string' && typeof bVal === 'string') {
          return sortConfig.direction === 'asc'
            ? aVal.localeCompare(bVal)
            : bVal.localeCompare(aVal)
        } else {
          return sortConfig.direction === 'asc'
            ? (aVal as number) - (bVal as number)
            : (bVal as number) - (aVal as number)
        }
      })
    }
    return result
  }, [debitos, filters, statusFilter, sortConfig])

  const handleSort = (key: string) => {
    let direction: 'asc' | 'desc' = 'asc'
    if (sortConfig && sortConfig.key === key && sortConfig.direction === 'asc') {
      direction = 'desc'
    }
    setSortConfig({ key, direction })
  }

  const SortableHead = ({
    label,
    sortKey,
    className = '',
  }: {
    label: string
    sortKey: string
    className?: string
  }) => (
    <TableHead
      onClick={() => handleSort(sortKey)}
      className={cn('cursor-pointer hover:bg-slate-100 select-none', className)}
    >
      <div
        className={cn('flex items-center gap-1', className.includes('text-right') && 'justify-end')}
      >
        {label}
        {sortConfig?.key === sortKey &&
          (sortConfig.direction === 'asc' ? (
            <ArrowUp className="w-3 h-3" />
          ) : (
            <ArrowDown className="w-3 h-3" />
          ))}
      </div>
    </TableHead>
  )

  const paginatedDebitos = useMemo(() => {
    const start = (page - 1) * pageSize
    return filteredDebitos.slice(start, start + pageSize)
  }, [filteredDebitos, page, pageSize])

  const totalPages = Math.ceil(filteredDebitos.length / pageSize)

  const isDebitoSelectable = (status: string) => ['Em Aberto', 'Parcelado'].includes(status)

  const selectableCount = filteredDebitos.filter((d) => isDebitoSelectable(d.labelStatus)).length

  const handleSelectAll = () => {
    const selectable = filteredDebitos
      .filter((d) => isDebitoSelectable(d.labelStatus))
      .map((d) => d.debito_id)
    setSelectedDebitos(selectable)
  }

  const handleSelectPage = () => {
    const selectableOnPage = paginatedDebitos
      .filter((d) => isDebitoSelectable(d.labelStatus))
      .map((d) => d.debito_id)

    const newSet = new Set(selectedDebitos)
    selectableOnPage.forEach((id) => newSet.add(id))
    setSelectedDebitos(Array.from(newSet))
  }

  const handleUnselectAll = () => setSelectedDebitos([])

  const handleUnselectPage = () => {
    const selectableOnPage = paginatedDebitos.map((d) => d.debito_id)
    setSelectedDebitos((prev) => prev.filter((id) => !selectableOnPage.includes(id)))
  }

  const handleSelectOne = (debitoId: number, checked: boolean) => {
    if (checked) setSelectedDebitos((prev) => [...prev, debitoId])
    else setSelectedDebitos((prev) => prev.filter((x) => x !== debitoId))
  }

  // Abertura do painel lateral de Detalhes Cadastrais tributários (sem modal)
  const handleAbrirDetalhesCadastrais = async (d: any) => {
    const idOrigem = d.idOrigem || Number(d.idFisico) || d.debito_id
    const setor = d.setorOrigem || (d.idFisico ? 'Imobiliario' : 'Contribuinte')

    const info = await resolverDadosCadastrais(setor, idOrigem)
    setDetalhesImovel(info.imovel || null)
    setDetalhesContribuinte(info.contribuinte || null)

    // Agrupar débitos próprios vs do imóvel
    if (info.imovel) {
      setDetalhesDebitosImovel([
        {
          idGuia: d.debito_id,
          exercicio: d.exercicio,
          tributo: d.tributo,
          valor: d.valor,
          status: d.labelStatus,
        },
      ])
      setDetalhesDebitosProprios([])
    } else {
      setDetalhesDebitosProprios([
        {
          idGuia: d.debito_id,
          exercicio: d.exercicio,
          tributo: d.tributo,
          valor: d.valor,
          status: d.labelStatus,
        },
      ])
      setDetalhesDebitosImovel([])
    }

    setDetalhesCadastraisOpen(true)
  }

  const handleAbrirBackfillCadastral = () => {
    // Se há linhas selecionadas, processar as selecionadas
    // Se nada estiver selecionado, processar todas da carteira que estejam sem Inscrição/Contribuinte/CPF
    let alvos: any[] = []
    if (selectedDebitos.length > 0) {
      alvos = debitos.filter((d) => selectedDebitos.includes(d.debito_id))
    } else {
      alvos = debitos.filter((d) => {
        const semInscricao =
          !d.inscricao ||
          d.inscricao === 'N/I' ||
          d.inscricao.startsWith('Cad. #') ||
          d.inscricao.startsWith('Imóvel #')
        const semContribuinte =
          !d.nome ||
          d.nome.startsWith('Carregando') ||
          d.nome === 'Contribuinte Não Identificado' ||
          d.nome.startsWith('Contribuinte #') ||
          d.nome.startsWith('Imóvel #')
        const semCpf = !d.cpfCnpj || d.cpfCnpj === '---' || d.cpfCnpj.trim() === ''
        return semInscricao || semContribuinte || semCpf
      })
    }

    if (alvos.length === 0) {
      toast.info('Nenhum débito pendente de atualização cadastral encontrado.')
      return
    }

    const formatados = alvos.map((d) => ({
      debito_id: d.debito_id,
      idOrigem: Number(d.idOrigem || d.idFisico || d.debito_id),
      setorOrigem: String(d.setorOrigem || 'Imobiliario'),
      inscricao: d.inscricao,
      nome: d.nome,
      cpfCnpj: d.cpfCnpj,
      crc: d.crc,
    }))

    setItensParaBackfill(formatados)
    setBackfillModalOpen(true)
  }

  const handleAbrirEnriquecerAssertiva = async () => {
    if (selectedDebitos.length === 0) {
      toast.info('Selecione ao menos um débito na grade para enriquecer via Assertiva.')
      return
    }

    // Verificar se as credenciais Assertiva estão configuradas
    try {
      const cfg = await checkAssertivaConfig()
      if (!cfg.configured) {
        toast.error('Assertiva não configurada', {
          description:
            'As chaves ASSERTIVA_CLIENT_ID e ASSERTIVA_CLIENT_SECRET não estão cadastradas no cofre de segredos da aplicação.',
        })
        return
      }
    } catch (e) {
      console.warn('Erro ao verificar config Assertiva:', e)
    }

    const selectedRows = debitos.filter((d) => selectedDebitos.includes(d.debito_id))

    // Resolver contribuintes vinculados via Fisico_outros -> Contribuintes (ou direto por CRC)
    const crcsSet = new Set<number>()
    const origensFisicoSet = new Set<number>()

    for (const row of selectedRows) {
      if (row.crc && typeof row.crc === 'number' && row.crc > 0) {
        crcsSet.add(row.crc)
      } else if (row.idOrigem && Number(row.idOrigem) > 0) {
        origensFisicoSet.add(Number(row.idOrigem))
      } else if (row.idFisico && !isNaN(Number(row.idFisico))) {
        origensFisicoSet.add(Number(row.idFisico))
      }
    }

    if (origensFisicoSet.size > 0) {
      try {
        const { data: fos } = await supabase
          .from('Fisico_outros')
          .select('Crc')
          .in('IdFisico', Array.from(origensFisicoSet))
        if (fos) {
          fos.forEach((fo: any) => {
            if (fo.Crc && Number(fo.Crc) > 0) {
              crcsSet.add(Number(fo.Crc))
            }
          })
        }
      } catch (e) {
        console.warn('Erro ao buscar CRCs vinculados em Fisico_outros:', e)
      }
    }

    const allCrcs = Array.from(crcsSet)
    let contribuintesEncontrados: any[] = []

    if (allCrcs.length > 0) {
      try {
        const { data: cList } = await supabase
          .from('Contribuintes')
          .select('CRC, Nome, CgcCpf, Telefones, Email, contatos(*)')
          .in('CRC', allCrcs)
        if (cList) {
          contribuintesEncontrados = cList
        }
      } catch (e) {
        console.warn('Erro ao carregar detalhes dos contribuintes:', e)
      }
    }

    // Se ainda não achou nada pelo banco, mas as linhas selecionadas têm CPF/Nome no state
    if (contribuintesEncontrados.length === 0) {
      contribuintesEncontrados = selectedRows
        .filter((r) => r.cpfCnpj && r.cpfCnpj !== '---')
        .map((r) => ({
          CRC: r.crc || r.debito_id,
          Nome: r.nome,
          CgcCpf: r.cpfCnpj,
          Telefones: '',
          Email: '',
          contatos: [],
        }))
    }

    if (contribuintesEncontrados.length === 0) {
      toast.error('Nenhum contribuinte com CPF/CNPJ localizado para os débitos selecionados.')
      return
    }

    setContribuintesParaAssertiva(contribuintesEncontrados)
    setAssertivaModalOpen(true)
  }

  const handleHigienizarCarteiraSelecionados = async () => {
    // Coleta os CRCs selecionados na carteira
    const selectedRows = debitos.filter((d) => selectedDebitos.includes(d.debito_id))
    const crcs = Array.from(
      new Set(
        selectedRows.map((d) => d.crc).filter((c): c is number => typeof c === 'number' && c > 0),
      ),
    )

    if (crcs.length === 0) {
      toast.error('Nenhum contribuinte com CRC identificado entre os itens selecionados.')
      return
    }

    setHigienizandoLote(true)
    try {
      const res = await higienizarContatosContribuintes(crcs, 'Carteira')
      toast.success(res.mensagem)
      loadData()
    } catch (e: any) {
      toast.error(e.message || 'Erro ao higienizar contatos da carteira.')
    } finally {
      setHigienizandoLote(false)
    }
  }

  const handleUpdateWallet = async () => {
    if (!editData.nome) return toast.error('Nome é obrigatório')
    setProcessing(true)
    const finalResp =
      editData.responsavel === 'none' || editData.responsavel === '' ? null : editData.responsavel
    const payload = { ...editData, responsavel: finalResp }

    const { error } = await supabase.from('carteiras').update(payload).eq('id', id!)
    if (error) {
      toast.error('Erro ao atualizar carteira')
    } else {
      toast.success('Carteira atualizada!')
      setEditModalOpen(false)
      loadData()
    }
    setProcessing(false)
  }

  const handleDeleteWallet = async () => {
    setProcessing(true)
    await supabase.from('carteiras').update({ status: 'Excluída' }).eq('id', id!)
    await (supabase as any).from('carteira_itens').delete().eq('carteira_id', id!)
    toast.success('Carteira excluída com sucesso.')
    navigate('/wallets')
  }

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center bg-[#F9FAFB]">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    )
  }

  if (accessDenied) {
    return (
      <div className="flex flex-col items-center justify-center h-full bg-[#F9FAFB] p-6 text-center">
        <div className="w-16 h-16 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mb-4 shadow-sm">
          <ShieldAlert className="w-8 h-8" />
        </div>
        <h2 className="text-2xl font-bold text-slate-900 mb-2">
          Você não tem acesso a esta carteira
        </h2>
        <p className="text-muted-foreground max-w-md mb-6 text-sm">
          Como usuário <strong>Operador</strong>, você só pode acessar e trabalhar nas carteiras
          atribuídas a você. Solicite inclusão a um Gerente ou Administrador.
        </p>
        <div className="flex gap-3">
          <Link to="/wallets">
            <Button className="gap-2">
              <ArrowLeft className="w-4 h-4" /> Voltar para Carteiras
            </Button>
          </Link>
          <Link to="/pesquisar-debitos">
            <Button variant="outline">Consultar Débitos</Button>
          </Link>
        </div>
      </div>
    )
  }

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  const metricAberto = debitos.filter((d) => d.labelStatus === 'Em Aberto')
  const metricQuitado = debitos.filter((d) => d.labelStatus === 'Quitado')
  const metricParcelado = debitos.filter((d) => d.labelStatus === 'Parcelado')

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full overflow-y-auto">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Link
            to="/wallets"
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Voltar para Carteiras
          </Link>
          <div className="flex items-center gap-3">
            <h2 className="text-2xl font-bold tracking-tight text-foreground">{carteira?.nome}</h2>
            {carteira?.status === 'Excluída' && (
              <span className="px-2 py-1 bg-red-100 text-red-700 text-xs font-semibold rounded-full uppercase">
                Excluída
              </span>
            )}
          </div>
          <p className="text-muted-foreground mt-1 text-sm">
            Responsável: {carteira?.responsavel || 'Não atribuído'} | Status: {carteira?.status}
          </p>
        </div>
        <div className="flex items-center gap-3 flex-wrap">
          {carteira?.status !== 'Excluída' && (
            <>
              <Button variant="outline" className="bg-white" onClick={() => setEditModalOpen(true)}>
                <Edit className="w-4 h-4 mr-2" /> Editar
              </Button>
              <Button
                variant="outline"
                className="bg-white text-destructive border-destructive/30 hover:bg-destructive/10"
                onClick={() => setDeleteModalOpen(true)}
              >
                <Trash2 className="w-4 h-4 mr-2" /> Excluir
              </Button>
            </>
          )}
          <Button
            variant="outline"
            className="bg-white text-slate-700 hover:text-primary hover:border-primary/50"
            onClick={handleAbrirBackfillCadastral}
            title="Preencher dados cadastrais faltantes (Inscrição, Contribuinte, CPF) consultando a API tributária"
          >
            <RefreshCw className="w-4 h-4 mr-2 text-primary" />
            Atualizar Cadastros
            {selectedDebitos.length > 0 ? ` (${selectedDebitos.length})` : ''}
          </Button>
          <Button
            variant="outline"
            className="bg-white text-indigo-700 border-indigo-200 hover:bg-indigo-50"
            onClick={handleAbrirEnriquecerAssertiva}
            disabled={selectedDebitos.length === 0}
            title="Enriquecer contatos (telefones e e-mails) dos débitos selecionados via API Assertiva"
          >
            <Sparkles className="w-4 h-4 mr-2 text-indigo-600" />
            Enriquecer Selecionados ({selectedDebitos.length})
          </Button>
          <Button
            variant="outline"
            className="bg-white"
            onClick={handleHigienizarCarteiraSelecionados}
            disabled={higienizandoLote || selectedDebitos.length === 0}
            title="Higieniza telefones e contatos dos devedores selecionados na carteira"
          >
            {higienizandoLote ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin text-primary" />
            ) : (
              <Wand2 className="w-4 h-4 mr-2 text-primary" />
            )}
            Higienizar ({selectedDebitos.length})
          </Button>
          <DisparoLoteModal
            carteiraId={id!}
            selectedIds={selectedDebitos}
            onSuccess={() => setSelectedDebitos([])}
          />
          <Link to={`/disparos?carteiraId=${id}`}>
            <Button variant="secondary" className="bg-white border">
              <Send className="w-4 h-4 mr-2" /> Histórico
            </Button>
          </Link>
        </div>
      </div>

      <div className="p-6 flex-1 flex flex-col min-h-0 w-full">
        <div className="flex flex-wrap gap-4 mb-6 shrink-0">
          <Card
            className={cn(
              'flex-1 min-w-[130px] cursor-pointer transition-all h-full',
              !statusFilter ? 'ring-2 ring-primary border-primary' : 'hover:border-primary/50',
            )}
            onClick={() => setStatusFilter(null)}
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-muted-foreground uppercase text-[18px]">
                Total da Carteira
              </CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-4xl font-bold">{debitos.length}</div>
              <p className="text-[20px] text-muted-foreground mt-1">
                {formatCurrency(debitos.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>

          <Card
            className={cn(
              'flex-1 min-w-[130px] cursor-pointer transition-all h-full',
              statusFilter === 'Em Aberto'
                ? 'ring-2 ring-blue-500 border-blue-500'
                : 'hover:border-blue-500/50',
            )}
            onClick={() => setStatusFilter(statusFilter === 'Em Aberto' ? null : 'Em Aberto')}
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-blue-600 uppercase text-[18px]">Em Aberto</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-4xl font-bold">{metricAberto.length}</div>
              <p className="text-[20px] text-muted-foreground mt-1">
                {formatCurrency(metricAberto.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>

          <Card
            className={cn(
              'flex-1 min-w-[130px] cursor-pointer transition-all h-full',
              statusFilter === 'Quitado'
                ? 'ring-2 ring-emerald-500 border-emerald-500'
                : 'hover:border-emerald-500/50',
            )}
            onClick={() => setStatusFilter(statusFilter === 'Quitado' ? null : 'Quitado')}
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-emerald-600 uppercase text-[18px]">Quitados</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="text-4xl font-bold">{metricQuitado.length}</div>
              <p className="text-[20px] text-muted-foreground mt-1">
                {formatCurrency(metricQuitado.reduce((acc, d) => acc + d.valor, 0))}
              </p>
            </CardContent>
          </Card>

          <Card
            className={cn(
              'flex-[2] min-w-[220px] cursor-pointer transition-all h-full',
              statusFilter === 'Parcelado'
                ? 'ring-2 ring-yellow-500 border-yellow-500'
                : 'hover:border-yellow-500/50',
            )}
            onClick={() => setStatusFilter(statusFilter === 'Parcelado' ? null : 'Parcelado')}
          >
            <CardHeader className="pb-2 pt-4 px-4">
              <CardTitle className="text-yellow-600 uppercase text-[18px]">Parcelado</CardTitle>
            </CardHeader>
            <CardContent className="pb-4 px-4">
              <div className="flex justify-between items-end gap-2 flex-wrap">
                <div className="text-4xl font-bold">{metricParcelado.length}</div>
                <div className="flex gap-3 text-right">
                  <div className="flex flex-col">
                    <span className="text-muted-foreground uppercase text-[16px]">
                      Valores Pagos
                    </span>
                    <span className="text-[18px] font-semibold text-emerald-600">
                      {formatCurrency(metricParcelado.reduce((acc, d) => acc + d.totalPago, 0))}
                    </span>
                  </div>
                  <div className="flex flex-col">
                    <span className="text-muted-foreground uppercase text-[16px]">Em Aberto</span>
                    <span className="text-[18px] font-semibold text-slate-800">
                      {formatCurrency(
                        metricParcelado.reduce(
                          (acc, d) => acc + Math.max(0, d.valor - d.totalPago),
                          0,
                        ),
                      )}
                    </span>
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="flex items-center gap-2 mb-4 bg-white p-3 border border-border rounded-lg shadow-sm shrink-0">
          <div className="flex-1 text-sm font-medium text-muted-foreground">
            Listando {filteredDebitos.length} débitos
          </div>
          <Sheet open={walletFiltersOpen} onOpenChange={setWalletFiltersOpen}>
            <SheetTrigger asChild>
              <Button variant="outline" className="bg-white">
                <SlidersHorizontal className="w-4 h-4 mr-2" />
                Filtros Avançados
              </Button>
            </SheetTrigger>
            <SheetContent className="w-[400px] sm:w-[540px] overflow-y-auto">
              <SheetHeader>
                <SheetTitle>Filtrar Débitos da Carteira</SheetTitle>
                <SheetDescription>Filtre os resultados exibidos na tabela abaixo.</SheetDescription>
              </SheetHeader>
              <div className="py-6 space-y-6">
                <div className="space-y-2">
                  <Label>ID Guia</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Busca Exata"
                      value={filters.idGuia}
                      onChange={(e) => setFilters({ ...filters, idGuia: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.idGuiaExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, idGuiaExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Cadastro (ID Físico)</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Busca Exata"
                      value={filters.idFisico}
                      onChange={(e) => setFilters({ ...filters, idFisico: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.idFisicoExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, idFisicoExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Exercício</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Ex: 2024"
                      value={filters.exercicio}
                      onChange={(e) => setFilters({ ...filters, exercicio: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.exercicioExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, exercicioExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Tributo</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Ex: IPTU"
                      value={filters.tributo}
                      onChange={(e) => setFilters({ ...filters, tributo: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.tributoExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, tributoExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Inscrição</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Contém..."
                      value={filters.inscricao}
                      onChange={(e) => setFilters({ ...filters, inscricao: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.inscricaoExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, inscricaoExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Contribuinte</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Contém nome..."
                      value={filters.contribuinte}
                      onChange={(e) => setFilters({ ...filters, contribuinte: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.contribuinteExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, contribuinteExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>CPF/CNPJ</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      placeholder="Apenas números..."
                      value={filters.cpfCnpj}
                      onChange={(e) => setFilters({ ...filters, cpfCnpj: e.target.value })}
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      <Switch
                        checked={filters.cpfCnpjExclude}
                        onCheckedChange={(c) => setFilters({ ...filters, cpfCnpjExclude: c })}
                      />
                      <Label className="text-xs">Excluir</Label>
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Valor Total (Faixa)</Label>
                  <div className="flex gap-2 items-center">
                    <Input
                      type="number"
                      placeholder="Mínimo"
                      value={filters.valorMin}
                      onChange={(e) => setFilters({ ...filters, valorMin: e.target.value })}
                    />
                    <span className="text-muted-foreground">-</span>
                    <Input
                      type="number"
                      placeholder="Máximo"
                      value={filters.valorMax}
                      onChange={(e) => setFilters({ ...filters, valorMax: e.target.value })}
                    />
                  </div>
                </div>

                <div className="space-y-2 pt-2 border-t">
                  <div className="flex items-center gap-2 mb-1">
                    <Switch
                      checked={filters.titularAtivoUnico}
                      onCheckedChange={(c) => setFilters({ ...filters, titularAtivoUnico: c })}
                    />
                    <Label className="text-sm font-medium">Apenas Titular Ativo Único</Label>
                  </div>
                  <p className="text-xs text-muted-foreground ml-11">
                    Exibe apenas débitos que possuem exatamente um contribuinte ativo (sem data de
                    saída) vinculado ao imóvel.
                  </p>
                </div>
              </div>
              <SheetFooter>
                <Button
                  variant="outline"
                  onClick={() =>
                    setFilters({
                      idGuia: '',
                      idGuiaExclude: false,
                      idFisico: '',
                      idFisicoExclude: false,
                      exercicio: '',
                      exercicioExclude: false,
                      tributo: '',
                      tributoExclude: false,
                      inscricao: '',
                      inscricaoExclude: false,
                      contribuinte: '',
                      contribuinteExclude: false,
                      cpfCnpj: '',
                      cpfCnpjExclude: false,
                      valorMin: '',
                      valorMax: '',
                      titularAtivoUnico: false,
                    })
                  }
                >
                  Limpar
                </Button>
                <Button onClick={() => setWalletFiltersOpen(false)}>Concluir</Button>
              </SheetFooter>
            </SheetContent>
          </Sheet>
        </div>

        <div className="bg-white border border-border rounded-lg shadow-sm flex-1 flex flex-col min-h-0 min-h-[400px]">
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                <TableRow>
                  <TableHead className="w-16 px-4">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <div
                          role="button"
                          tabIndex={0}
                          className="inline-flex items-center justify-center h-7 px-1.5 rounded-md hover:bg-slate-200 data-[state=open]:bg-muted cursor-pointer"
                        >
                          <Checkbox
                            checked={
                              selectedDebitos.length === 0
                                ? false
                                : selectedDebitos.length >= selectableCount && selectableCount > 0
                                  ? true
                                  : 'indeterminate'
                            }
                            className="pointer-events-none"
                          />
                          <ChevronDown className="w-3 h-3 ml-1.5 text-muted-foreground" />
                        </div>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="start">
                        <DropdownMenuItem onClick={handleSelectAll}>
                          Selecionar Todos ({selectableCount})
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleSelectPage}>
                          Selecionar Página (
                          {paginatedDebitos.filter((d) => isDebitoSelectable(d.labelStatus)).length}
                          )
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleUnselectAll}>
                          Desmarcar Todos
                        </DropdownMenuItem>
                        <DropdownMenuItem onClick={handleUnselectPage}>
                          Desmarcar Página
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableHead>
                  <SortableHead sortKey="idFisico" label="Cadastro" className="w-[110px]" />
                  <SortableHead sortKey="exercicio" label="Exercício" className="w-[110px]" />
                  <SortableHead sortKey="tributo" label="Tributo" className="w-[120px]" />
                  <SortableHead sortKey="labelStatus" label="Status" className="w-[140px]" />
                  <SortableHead sortKey="inscricao" label="Inscrição" />
                  <SortableHead sortKey="nome" label="Contribuinte" />
                  <SortableHead sortKey="cpfCnpj" label="CPF/CNPJ" />
                  <SortableHead sortKey="valor" label="Valor" className="text-right" />
                  <TableHead className="text-right w-[120px]">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {paginatedDebitos.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="h-32 text-center text-muted-foreground">
                      {carteira?.status === 'Excluída'
                        ? 'Os débitos desta carteira foram liberados após a exclusão.'
                        : 'Nenhum débito encontrado.'}
                    </TableCell>
                  </TableRow>
                ) : (
                  paginatedDebitos.map((d) => {
                    const isSelectable = isDebitoSelectable(d.labelStatus)
                    return (
                      <TableRow
                        key={d.debito_id}
                        className={selectedDebitos.includes(d.debito_id) ? 'bg-slate-50' : ''}
                      >
                        <TableCell className="px-4">
                          <Checkbox
                            disabled={!isSelectable}
                            checked={isSelectable && selectedDebitos.includes(d.debito_id)}
                            onCheckedChange={(c) => handleSelectOne(d.debito_id, !!c)}
                          />
                        </TableCell>
                        <TableCell className="font-mono text-[14px]">{d.idFisico}</TableCell>
                        <TableCell className="text-[14px]">{d.exercicio}</TableCell>
                        <TableCell className="text-[14px]">{d.tributo}</TableCell>
                        <TableCell>
                          <span className="text-[14px]">{d.labelStatus}</span>
                        </TableCell>
                        <TableCell className="font-mono text-[1rem]">{d.inscricao}</TableCell>
                        <TableCell
                          className="font-medium text-sm max-w-[250px] truncate"
                          title={d.nome}
                        >
                          {d.nome}
                        </TableCell>
                        <TableCell className="text-[1rem]">{d.cpfCnpj}</TableCell>
                        <TableCell className="text-right font-medium text-[1rem]">
                          {formatCurrency(d.valor)}
                        </TableCell>
                        <TableCell className="text-right whitespace-nowrap">
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 bg-white"
                            onClick={() => handleAbrirDetalhesCadastrais(d)}
                            title="Ver Cadastro Tributário (Imóvel / Contribuinte)"
                          >
                            <Building className="w-3.5 h-3.5 text-slate-700" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 bg-white ml-1.5"
                            onClick={() => setSelectedDebitId(d.debito_id)}
                            title="Detalhes do Débito e Contatos"
                          >
                            <Eye className="w-3.5 h-3.5" />
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            className="h-8 bg-white ml-1.5"
                            onClick={() => setTimelineDebitoId(d.debito_id)}
                            title="Régua de Cobrança"
                          >
                            <GitCommitHorizontal className="w-3.5 h-3.5 text-primary" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
          <div className="p-3 bg-white border-t border-border shrink-0">
            <GridPaginationSelection
              selectedCount={selectedDebitos.length}
              totalCount={filteredDebitos.length}
              currentPageCount={paginatedDebitos.length}
              onSelectAll={handleSelectAll}
              onSelectPage={handleSelectPage}
              onDeselectAll={handleUnselectAll}
              onDeselectPage={handleUnselectPage}
              isPageFullySelected={
                paginatedDebitos.length > 0 &&
                paginatedDebitos
                  .filter((d) => isDebitoSelectable(d.labelStatus))
                  .every((d) => selectedDebitos.includes(d.debito_id))
              }
              isAllSelected={
                selectedDebitos.length > 0 && selectedDebitos.length >= selectableCount
              }
              currentPage={page}
              totalPages={totalPages || 1}
              pageSize={pageSize}
              onPageChange={(p) => setPage(p)}
              onPageSizeChange={(v) => {
                setPageSize(v)
                setPage(1)
              }}
              itemName="débitos"
            />
          </div>
        </div>

        <div className="mt-4 shrink-0">
          <h3 className="text-sm font-semibold text-muted-foreground mb-2 uppercase tracking-wide">
            Comunicação & Disparos
          </h3>
          <WalletDisparosTabs carteiraId={id!} />
        </div>
      </div>

      <DebitDetailsSheet
        debitoId={selectedDebitId}
        carteiraId={id!}
        open={!!selectedDebitId}
        onOpenChange={(o) => !o && setSelectedDebitId(null)}
      />

      <TimelineModal
        debitoId={timelineDebitoId}
        open={!!timelineDebitoId}
        onOpenChange={(o) => !o && setTimelineDebitoId(null)}
      />

      {/* Modal de Backfill Cadastral em Lote */}
      <BackfillCadastralModal
        open={backfillModalOpen}
        onOpenChange={setBackfillModalOpen}
        itens={itensParaBackfill}
        onSuccess={() => {
          loadData()
          setSelectedDebitos([])
        }}
      />

      {/* Modal de Enriquecimento via Assertiva em Lote */}
      <EnriquecerAssertivaModal
        open={assertivaModalOpen}
        onOpenChange={setAssertivaModalOpen}
        selectedContribuintes={contribuintesParaAssertiva}
        onSuccess={() => {
          loadData()
          setSelectedDebitos([])
        }}
      />

      {/* Painel lateral de Detalhes Cadastrais tributários (Imóvel / Contribuinte) */}
      <DetalhesCadastraisSheet
        open={detalhesCadastraisOpen}
        onOpenChange={setDetalhesCadastraisOpen}
        imovel={detalhesImovel}
        contribuinte={detalhesContribuinte}
        debitosImovel={detalhesDebitosImovel}
        debitosProprios={detalhesDebitosProprios}
        onSelectCrc={async (crc) => {
          const c = await resolverContribuintePorCrc(crc)
          if (c) {
            setDetalhesContribuinte(c)
            setDetalhesImovel(null)
          }
        }}
        onSelectIdFisico={async (idFisico) => {
          const im = await resolverImovelPorIdFisico(idFisico)
          if (im) {
            setDetalhesImovel(im)
            setDetalhesContribuinte(null)
          }
        }}
      />

      <Dialog open={editModalOpen} onOpenChange={setEditModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Editar Carteira</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                value={editData.nome}
                onChange={(e) => setEditData({ ...editData, nome: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label>Responsável</Label>
              <Select
                value={editData.responsavel || 'none'}
                onValueChange={(v) =>
                  setEditData({ ...editData, responsavel: v === 'none' ? '' : v })
                }
              >
                <SelectTrigger>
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
            <div className="space-y-2">
              <Label>Status</Label>
              <Select
                value={editData.status}
                onValueChange={(v) => setEditData({ ...editData, status: v })}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Ativa">Ativa</SelectItem>
                  <SelectItem value="Em Espera">Em Espera</SelectItem>
                  <SelectItem value="Pausada">Pausada</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditModalOpen(false)}>
              Cancelar
            </Button>
            <Button onClick={handleUpdateWallet} disabled={processing}>
              {processing ? 'Salvando...' : 'Salvar'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteModalOpen} onOpenChange={setDeleteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Carteira</DialogTitle>
            <DialogDescription>
              A carteira será marcada como excluída e seus débitos retornarão para a tela de
              Consulta de Débitos para novas associações. O histórico de ações e disparos realizados
              nesta carteira será preservado.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter className="mt-4">
            <Button variant="outline" onClick={() => setDeleteModalOpen(false)}>
              Cancelar
            </Button>
            <Button variant="destructive" onClick={handleDeleteWallet} disabled={processing}>
              {processing ? 'Excluindo...' : 'Confirmar Exclusão'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
