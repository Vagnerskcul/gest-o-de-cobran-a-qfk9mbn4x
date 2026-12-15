import { useCallback, useEffect, useState } from 'react'
import {
  Archive,
  ArchiveRestore,
  FolderPlus,
  Link2,
  Loader2,
  Mail,
  MessageSquare,
  RefreshCw,
  Send,
  Tags,
} from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { useAuth } from '@/hooks/use-auth'
import {
  atualizarCampanhaCadastro,
  criarCampanhaCadastro,
  fetchCampanhasCadastro,
  fetchDisparosSemCadastro,
  vincularDisparoCadastro,
  type CampanhaCadastro,
  type DisparoSemCadastro,
} from '@/services/campanhas-cadastro'

const fmtNum = (n: number) => n.toLocaleString('pt-BR')
const fmtData = (iso: string | null) =>
  iso
    ? new Date(iso).toLocaleString('pt-BR', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '-'

interface CadastroCampanhasProps {
  /** Leva para a seleção de contribuintes já filtrando quem não recebeu a campanha */
  onEnviarParaQuemFaltou: (cadastro: { id: string; nome: string }) => void
}

/**
 * Cadastro de campanhas: cada campanha (ex.: "IPTU 2027") agrupa vários disparos, para
 * saber quem já recebeu e disparar só para quem ainda não recebeu.
 */
export function CadastroCampanhas({ onEnviarParaQuemFaltou }: CadastroCampanhasProps) {
  const { user } = useAuth()
  const [cadastros, setCadastros] = useState<CampanhaCadastro[]>([])
  const [semCadastro, setSemCadastro] = useState<DisparoSemCadastro[]>([])
  const [loading, setLoading] = useState(true)
  const [nome, setNome] = useState('')
  const [descricao, setDescricao] = useState('')
  const [salvando, setSalvando] = useState(false)
  const [vinculando, setVinculando] = useState<string | null>(null)

  const carregar = useCallback(async () => {
    setLoading(true)
    try {
      const [c, s] = await Promise.all([fetchCampanhasCadastro(), fetchDisparosSemCadastro()])
      setCadastros(c)
      setSemCadastro(s)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    carregar()
  }, [carregar])

  const ativas = cadastros.filter((c) => c.ativa)

  const handleCriar = async (e: React.FormEvent) => {
    e.preventDefault()
    setSalvando(true)
    const res = await criarCampanhaCadastro(nome, descricao, user?.id)
    setSalvando(false)
    if (res.error) {
      toast.error(res.error)
      return
    }
    toast.success(`Campanha "${res.data?.nome}" cadastrada.`)
    setNome('')
    setDescricao('')
    carregar()
  }

  const handleArquivar = async (c: CampanhaCadastro) => {
    const err = await atualizarCampanhaCadastro(c.id, { ativa: !c.ativa })
    if (err) {
      toast.error(err)
      return
    }
    toast.success(c.ativa ? `"${c.nome}" arquivada.` : `"${c.nome}" reativada.`)
    carregar()
  }

  const handleVincular = async (disparo: DisparoSemCadastro, cadastroId: string) => {
    setVinculando(disparo.id)
    const err = await vincularDisparoCadastro(disparo.id, cadastroId)
    setVinculando(null)
    if (err) {
      toast.error(`Não foi possível vincular: ${err}`)
      return
    }
    const alvo = cadastros.find((c) => c.id === cadastroId)
    toast.success(`Disparo "${disparo.nome}" vinculado a "${alvo?.nome ?? 'campanha'}".`)
    carregar()
  }

  return (
    <div className="flex-1 min-h-0 overflow-auto space-y-6 pb-6">
      {/* Nova campanha */}
      <form onSubmit={handleCriar} className="bg-white border rounded-lg p-5 space-y-4 shadow-sm">
        <div className="flex items-center gap-2">
          <FolderPlus className="w-5 h-5 text-primary" />
          <h2 className="text-base font-semibold text-slate-900">Nova campanha</h2>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-[1fr_2fr_auto] gap-3 items-end">
          <div className="space-y-1.5">
            <Label htmlFor="cad-nome" className="text-sm">
              Nome
            </Label>
            <Input
              id="cad-nome"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              placeholder="Ex.: IPTU 2027"
              disabled={salvando}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="cad-desc" className="text-sm">
              Descrição (opcional)
            </Label>
            <Input
              id="cad-desc"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              placeholder="Ex.: Lembrete de vencimento do IPTU 2027"
              disabled={salvando}
            />
          </div>
          <Button type="submit" disabled={salvando || !nome.trim()}>
            {salvando ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <FolderPlus className="w-4 h-4 mr-2" />
            )}
            Cadastrar
          </Button>
        </div>
      </form>

      {/* Campanhas cadastradas */}
      <div className="bg-white border rounded-lg shadow-sm">
        <div className="flex items-center justify-between p-5 pb-3">
          <div className="flex items-center gap-2">
            <Tags className="w-5 h-5 text-primary" />
            <h2 className="text-base font-semibold text-slate-900">Campanhas cadastradas</h2>
          </div>
          <Button variant="outline" size="sm" onClick={carregar} disabled={loading}>
            <RefreshCw className={`w-4 h-4 mr-1.5 ${loading ? 'animate-spin' : ''}`} />
            Atualizar
          </Button>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Campanha</TableHead>
              <TableHead className="text-right">Disparos</TableHead>
              <TableHead className="text-right">Já receberam</TableHead>
              <TableHead className="text-right">Na fila</TableHead>
              <TableHead>Último disparo</TableHead>
              <TableHead className="text-right">Ações</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {cadastros.length === 0 && !loading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-8">
                  Nenhuma campanha cadastrada ainda.
                </TableCell>
              </TableRow>
            )}
            {cadastros.map((c) => (
              <TableRow key={c.id} className={c.ativa ? '' : 'opacity-60'}>
                <TableCell>
                  <div className="font-medium text-sm text-slate-900 flex items-center gap-2">
                    {c.nome}
                    {!c.ativa && (
                      <Badge variant="outline" className="text-xs">
                        Arquivada
                      </Badge>
                    )}
                  </div>
                  {c.descricao && (
                    <div className="text-xs text-muted-foreground">{c.descricao}</div>
                  )}
                </TableCell>
                <TableCell className="text-right text-sm">{fmtNum(c.total_disparos)}</TableCell>
                <TableCell className="text-right text-sm font-semibold text-emerald-700">
                  {fmtNum(c.contribuintes_enviados)}
                </TableCell>
                <TableCell className="text-right text-sm text-amber-700">
                  {fmtNum(c.contribuintes_pendentes)}
                </TableCell>
                <TableCell className="text-sm text-slate-600">
                  {fmtData(c.ultimo_disparo_em)}
                </TableCell>
                <TableCell className="text-right">
                  <div className="flex justify-end gap-2">
                    {c.ativa && (
                      <Button
                        size="sm"
                        onClick={() => onEnviarParaQuemFaltou({ id: c.id, nome: c.nome })}
                      >
                        <Send className="w-4 h-4 mr-1.5" />
                        Enviar para quem não recebeu
                      </Button>
                    )}
                    <Button variant="outline" size="sm" onClick={() => handleArquivar(c)}>
                      {c.ativa ? (
                        <Archive className="w-4 h-4 mr-1.5" />
                      ) : (
                        <ArchiveRestore className="w-4 h-4 mr-1.5" />
                      )}
                      {c.ativa ? 'Arquivar' : 'Reativar'}
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>

      {/* Disparos antigos sem campanha */}
      <div className="bg-white border rounded-lg shadow-sm">
        <div className="p-5 pb-3 space-y-1">
          <div className="flex items-center gap-2">
            <Link2 className="w-5 h-5 text-primary" />
            <h2 className="text-base font-semibold text-slate-900">
              Disparos sem campanha ({fmtNum(semCadastro.length)})
            </h2>
          </div>
          <p className="text-sm text-muted-foreground">
            Vincule os disparos já feitos a uma campanha cadastrada para que quem já recebeu não
            receba de novo.
          </p>
        </div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Disparo</TableHead>
              <TableHead>Canal</TableHead>
              <TableHead>Data</TableHead>
              <TableHead className="text-right">Selecionados</TableHead>
              <TableHead className="text-right">Enviados</TableHead>
              <TableHead className="w-[260px]">Vincular à campanha</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {semCadastro.length === 0 && !loading && (
              <TableRow>
                <TableCell colSpan={6} className="text-center text-sm text-muted-foreground py-8">
                  Todos os disparos já estão vinculados a uma campanha.
                </TableCell>
              </TableRow>
            )}
            {semCadastro.map((d) => (
              <TableRow key={d.id}>
                <TableCell className="text-sm font-medium text-slate-900">{d.nome}</TableCell>
                <TableCell className="text-sm">
                  <span className="inline-flex items-center gap-1.5">
                    {d.canal === 'WhatsApp' ? (
                      <MessageSquare className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Mail className="w-4 h-4 text-blue-600" />
                    )}
                    {d.canal}
                  </span>
                </TableCell>
                <TableCell className="text-sm text-slate-600">{fmtData(d.created_at)}</TableCell>
                <TableCell className="text-right text-sm">
                  {fmtNum(d.total_selecionados || 0)}
                </TableCell>
                <TableCell className="text-right text-sm">
                  {fmtNum(d.total_enviados || 0)}
                </TableCell>
                <TableCell>
                  <Select
                    value=""
                    onValueChange={(v) => handleVincular(d, v)}
                    disabled={vinculando === d.id || ativas.length === 0}
                  >
                    <SelectTrigger className="h-9">
                      <SelectValue
                        placeholder={
                          ativas.length === 0
                            ? 'Cadastre uma campanha antes'
                            : 'Escolher campanha...'
                        }
                      />
                    </SelectTrigger>
                    <SelectContent>
                      {ativas.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.nome}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  )
}
