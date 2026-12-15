import { useEffect, useState } from 'react'
import { Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useAuth } from '@/hooks/use-auth'
import {
  criarCampanhaCadastro,
  fetchCampanhasCadastro,
  type CampanhaCadastro,
} from '@/services/campanhas-cadastro'

interface CampanhaCadastroPickerProps {
  value: string | null
  onChange: (cadastro: { id: string; nome: string } | null) => void
  disabled?: boolean
}

/** Escolhe uma campanha cadastrada (ou cadastra uma nova na hora) para o disparo. */
export function CampanhaCadastroPicker({ value, onChange, disabled }: CampanhaCadastroPickerProps) {
  const { user } = useAuth()
  const [lista, setLista] = useState<CampanhaCadastro[]>([])
  const [carregando, setCarregando] = useState(true)
  const [criando, setCriando] = useState(false)
  const [novoNome, setNovoNome] = useState('')
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    let ativo = true
    fetchCampanhasCadastro()
      .then((l) => {
        if (!ativo) return
        setLista(l.filter((c) => c.ativa))
        if (l.length === 0) setCriando(true)
      })
      .finally(() => ativo && setCarregando(false))
    return () => {
      ativo = false
    }
  }, [])

  // Mantém o nome em sincronia quando o valor vem de fora (ex.: filtro "não recebeu")
  useEffect(() => {
    if (!value) return
    const c = lista.find((x) => x.id === value)
    if (c) onChange({ id: c.id, nome: c.nome })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, lista])

  const handleCriar = async () => {
    setSalvando(true)
    const res = await criarCampanhaCadastro(novoNome, undefined, user?.id)
    setSalvando(false)
    if (res.error || !res.data) {
      toast.error(res.error || 'Não foi possível cadastrar a campanha.')
      return
    }
    const nova = res.data
    setLista((prev) => [
      {
        id: nova.id,
        nome: nova.nome,
        descricao: null,
        ativa: true,
        created_at: new Date().toISOString(),
        total_disparos: 0,
        contribuintes_enviados: 0,
        contribuintes_pendentes: 0,
        ultimo_disparo_em: null,
      },
      ...prev,
    ])
    onChange({ id: nova.id, nome: nova.nome })
    setNovoNome('')
    setCriando(false)
    toast.success(`Campanha "${nova.nome}" cadastrada.`)
  }

  if (criando) {
    return (
      <div className="flex gap-2">
        <Input
          autoFocus
          value={novoNome}
          onChange={(e) => setNovoNome(e.target.value)}
          placeholder="Nome da nova campanha (ex.: IPTU 2027)"
          disabled={disabled || salvando}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              if (novoNome.trim()) handleCriar()
            }
          }}
        />
        <Button
          type="button"
          onClick={handleCriar}
          disabled={disabled || salvando || !novoNome.trim()}
        >
          {salvando ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Cadastrar'}
        </Button>
        {lista.length > 0 && (
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setCriando(false)}
            aria-label="Cancelar"
          >
            <X className="w-4 h-4" />
          </Button>
        )}
      </div>
    )
  }

  return (
    <div className="flex gap-2">
      <Select
        value={value || ''}
        onValueChange={(id) => {
          const c = lista.find((x) => x.id === id)
          onChange(c ? { id: c.id, nome: c.nome } : null)
        }}
        disabled={disabled || carregando}
      >
        <SelectTrigger className="w-full">
          <SelectValue placeholder={carregando ? 'Carregando...' : 'Escolha a campanha'} />
        </SelectTrigger>
        <SelectContent>
          {lista.map((c) => (
            <SelectItem key={c.id} value={c.id}>
              {c.nome}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      <Button
        type="button"
        variant="outline"
        onClick={() => setCriando(true)}
        disabled={disabled}
        title="Cadastrar nova campanha"
      >
        <Plus className="w-4 h-4 mr-1" />
        Nova
      </Button>
    </div>
  )
}
