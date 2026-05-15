import { useEffect, useState, useMemo } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, Wand2, Loader2, Pencil, XCircle } from 'lucide-react'
import { EnriquecimentoManager } from '@/components/EnriquecimentoManager'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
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
import { Checkbox } from '@/components/ui/checkbox'
import { Input } from '@/components/ui/input'
import { useToast } from '@/hooks/use-toast'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'

function parsePhones(str: string | null) {
  if (!str) return []
  const digits = str.replace(/\D/g, '')
  const phones: { type: string; val: string }[] = []
  let current = digits

  let attempts = 0
  while (current.length > 0 && attempts < 10) {
    attempts++

    // 11 digits: DDD (2) + 9 + 8 digits
    const match11 = current.match(/^([1-9]{2}9[0-9]{8})(.*)$/)
    if (match11) {
      phones.push({ type: 'telefone_celular', val: match11[1] })
      current = match11[2]
      continue
    }
    // 10 digits: DDD (2) + [2-8] + 7 digits
    const match10 = current.match(/^([1-9]{2}[2-8][0-9]{7})(.*)$/)
    if (match10) {
      phones.push({ type: 'telefone_fixo', val: match10[1] })
      current = match10[2]
      continue
    }
    // 9 digits: 9 + 8 digits -> assume DDD 14
    const match9 = current.match(/^(9[0-9]{8})(.*)$/)
    if (match9) {
      phones.push({ type: 'telefone_celular', val: '14' + match9[1] })
      current = match9[2]
      continue
    }
    // 8 digits: [2-8] + 7 digits -> assume DDD 14
    const match8 = current.match(/^([2-8][0-9]{7})(.*)$/)
    if (match8) {
      phones.push({ type: 'telefone_fixo', val: '14' + match8[1] })
      current = match8[2]
      continue
    }
    break
  }
  return phones
}

export default function Higienizacao() {
  const [searchParams] = useSearchParams()
  const carteiraId = searchParams.get('carteiraId')
  const [contribuintes, setContribuintes] = useState<any[]>([])
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCrcs, setSelectedCrcs] = useState<number[]>([])
  const { toast } = useToast()
  const [carteirasOpts, setCarteirasOpts] = useState<any[]>([])

  const [overrides, setOverrides] = useState<Record<number, any[]>>({})
  const [editingSugg, setEditingSugg] = useState<any>(null)

  useEffect(() => {
    if (!carteiraId) {
      supabase
        .from('carteiras')
        .select('id, nome')
        .order('created_at', { ascending: false })
        .then(({ data }) => setCarteirasOpts(data || []))
    }
  }, [carteiraId])

  const loadLogs = async () => {
    const { data } = await supabase
      .from('logs_higienizacao')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    setLogs(data || [])
  }

  const loadData = async () => {
    if (!carteiraId) {
      setLoading(false)
      return
    }
    setLoading(true)

    const { data, error } = await supabase
      .from('carteira_debitos')
      .select(`
        Debitos_imoveis (
          Fisicos (
            Fisico_outros (
              Contribuintes ( CRC, Nome, Telefones, Email, CgcCpf, contatos (id, tipo, valor) )
            )
          )
        )
      `)
      .eq('carteira_id', carteiraId)

    if (error) {
      console.error('Erro ao carregar dados:', error)
      toast({
        title: 'Erro',
        description: 'Não foi possível carregar os dados para higienização.',
        variant: 'destructive',
      })
    }

    const uniqueMap = new Map()
    data?.forEach((cd: any) => {
      const fisicos = cd.Debitos_imoveis?.Fisicos
      const fArray = Array.isArray(fisicos) ? fisicos : fisicos ? [fisicos] : []

      fArray.forEach((f: any) => {
        if (!f?.Fisico_outros) return
        const foArray = Array.isArray(f.Fisico_outros) ? f.Fisico_outros : [f.Fisico_outros]

        foArray.forEach((fo: any) => {
          const c = fo.Contribuintes
          if (c) {
            const cArr = Array.isArray(c) ? c : [c]
            cArr.forEach((cont: any) => {
              if (cont && !uniqueMap.has(cont.CRC)) {
                uniqueMap.set(cont.CRC, cont)
              }
            })
          }
        })
      })
    })

    setContribuintes(Array.from(uniqueMap.values()))
    await loadLogs()
    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [carteiraId])

  const suggestions = useMemo(() => {
    return contribuintes
      .map((c) => {
        const parsed = parsePhones(c.Telefones)
        const existingVals = (Array.isArray(c.contatos) ? c.contatos : []).map(
          (ct: any) => ct.valor,
        )

        let newParsed = overrides[c.CRC] || parsed.filter((p) => !existingVals.includes(p.val))

        if (newParsed.length > 0 || overrides[c.CRC]) {
          if (newParsed.length === 0) return null

          return {
            ...c,
            parsed: newParsed,
            sugestaoStr: newParsed
              .map((p: any) => {
                let lbl = p.type
                if (lbl === 'telefone_fixo') lbl = 'Fixo'
                else if (lbl === 'telefone_celular') lbl = 'Celular'
                else if (lbl === 'celular_conjuge') lbl = 'Cônjuge'
                else if (lbl === 'celular_pai') lbl = 'Pai'
                else if (lbl === 'celular_mae') lbl = 'Mãe'
                return `${p.val} (${lbl})`
              })
              .join(' ; '),
          }
        }
        return null
      })
      .filter(Boolean)
  }, [contribuintes, overrides])

  const handleApplyCorrections = async () => {
    if (selectedCrcs.length === 0) return

    const updates = suggestions.filter((s: any) => selectedCrcs.includes(s.CRC))
    const { data: userData } = await supabase.auth.getUser()

    for (const u of updates) {
      for (const p of u.parsed) {
        await supabase.from('contatos').insert({
          contribuinte_crc: u.CRC,
          tipo: p.type,
          valor: p.val,
          principal: p === u.parsed[0],
        })
      }

      await supabase.from('logs_higienizacao').insert({
        contribuinte_crc: u.CRC,
        acao: 'correcao_manual',
        detalhes: { original: u.Telefones, parsed: u.parsed },
        user_id: userData?.user?.id,
      })

      await supabase.from('Contribuintes').update({ Telefones: null }).eq('CRC', u.CRC)
    }

    toast({ title: 'Sucesso', description: `${updates.length} correções aplicadas.` })
    setSelectedCrcs([])
    setOverrides({})
    loadData()
  }

  const activeEditList = editingSugg ? overrides[editingSugg.CRC] || editingSugg.parsed : []

  if (loading)
    return (
      <div className="flex h-full items-center justify-center text-muted-foreground">
        <Loader2 className="w-6 h-6 animate-spin mr-2" /> Carregando dados...
      </div>
    )

  if (!carteiraId) {
    return (
      <div className="flex flex-col h-full items-center justify-center text-muted-foreground bg-[#F9FAFB] p-6">
        <Wand2 className="w-12 h-12 mb-4 text-slate-300" />
        <h3 className="text-lg font-medium text-slate-700 mb-2">Selecione uma Carteira</h3>
        <p className="text-sm text-slate-500 mb-6 text-center max-w-md">
          Escolha uma das carteiras disponíveis para iniciar o processo de higienização e
          enriquecimento de dados.
        </p>
        <div className="w-full max-w-xs">
          <Select
            onValueChange={(val) => (window.location.href = `/higienizacao?carteiraId=${val}`)}
          >
            <SelectTrigger>
              <SelectValue placeholder="Selecionar Carteira..." />
            </SelectTrigger>
            <SelectContent>
              {carteirasOpts.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>
    )
  }

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <Link
            to={carteiraId ? `/wallets/${carteiraId}` : '/wallets'}
            className="inline-flex items-center text-sm font-medium text-primary hover:underline mb-2"
          >
            <ArrowLeft className="w-4 h-4 mr-1" /> Voltar para a Carteira
          </Link>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            Higienização e Enriquecimento
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Corrija dados e mantenha o histórico de enriquecimento da base normalizada.
          </p>
        </div>
      </div>

      <div className="p-4 md:p-6 w-full flex-1 flex flex-col min-h-0">
        <Tabs defaultValue="correcoes" className="flex flex-col h-full w-full">
          <TabsList className="grid w-full grid-cols-3 max-w-[600px] mb-4">
            <TabsTrigger value="correcoes">Correções Sugeridas</TabsTrigger>
            <TabsTrigger value="enriquecimento">Enriquecimento</TabsTrigger>
            <TabsTrigger value="historico">Histórico (Logs)</TabsTrigger>
          </TabsList>

          <TabsContent
            value="correcoes"
            className="flex-1 flex flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
          >
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
              <p className="text-sm text-slate-600 max-w-2xl">
                O sistema identificou <strong>{suggestions.length}</strong> contatos legados que
                podem ser convertidos para o novo formato normalizado (Fixo/Celular).
              </p>
              <Button
                onClick={handleApplyCorrections}
                disabled={selectedCrcs.length === 0}
                className="bg-primary text-white whitespace-nowrap"
              >
                Aplicar Selecionados ({selectedCrcs.length})
              </Button>
            </div>

            <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden flex-1 flex flex-col">
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                    <TableRow>
                      <TableHead className="w-12">
                        <Checkbox
                          checked={
                            suggestions.length > 0 && selectedCrcs.length === suggestions.length
                          }
                          onCheckedChange={(c) =>
                            setSelectedCrcs(c ? suggestions.map((s: any) => s.CRC) : [])
                          }
                        />
                      </TableHead>
                      <TableHead className="w-[30%]">Contribuinte</TableHead>
                      <TableHead className="w-[30%]">Telefone Original</TableHead>
                      <TableHead className="w-[30%]">Correção Sugerida (Tipo)</TableHead>
                      <TableHead className="w-[10%]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {suggestions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center p-8 text-muted-foreground">
                          Nenhuma correção sugerida encontrada.
                        </TableCell>
                      </TableRow>
                    ) : (
                      suggestions.map((s: any) => (
                        <TableRow key={s.CRC}>
                          <TableCell>
                            <Checkbox
                              checked={selectedCrcs.includes(s.CRC)}
                              onCheckedChange={(c) =>
                                setSelectedCrcs((prev) =>
                                  c ? [...prev, s.CRC] : prev.filter((x) => x !== s.CRC),
                                )
                              }
                            />
                          </TableCell>
                          <TableCell className="font-medium text-xs">{s.Nome}</TableCell>
                          <TableCell className="text-xs text-destructive break-all max-w-[200px]">
                            {s.Telefones}
                          </TableCell>
                          <TableCell className="text-xs text-emerald-600 font-bold">
                            {s.sugestaoStr}
                          </TableCell>
                          <TableCell className="text-right">
                            <Button
                              variant="ghost"
                              size="sm"
                              title="Editar Sugestão"
                              onClick={() => setEditingSugg(s)}
                            >
                              <Pencil className="w-4 h-4 text-slate-500" />
                            </Button>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>

          <TabsContent
            value="enriquecimento"
            className="flex-1 flex flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
          >
            <div className="bg-white p-4 md:p-6 rounded-lg border shadow-sm flex-1 flex flex-col min-h-0 w-full">
              <EnriquecimentoManager
                carteiraId={carteiraId}
                contribuintes={contribuintes}
                onLogAdded={loadLogs}
              />
            </div>
          </TabsContent>

          <TabsContent
            value="historico"
            className="flex-1 flex flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
          >
            <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden flex-1 flex flex-col w-full">
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                    <TableRow>
                      <TableHead className="w-[15%]">Data</TableHead>
                      <TableHead className="w-[20%]">Ação</TableHead>
                      <TableHead className="w-[15%]">Contribuinte (CRC)</TableHead>
                      <TableHead className="w-[50%]">Detalhes</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {logs.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center p-8 text-muted-foreground">
                          Nenhum registro de higienização encontrado.
                        </TableCell>
                      </TableRow>
                    ) : (
                      logs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="text-xs whitespace-nowrap">
                            {new Date(log.created_at).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-xs font-medium">
                            {log.acao === 'exportacao_enriquecimento' && 'Exportação'}
                            {log.acao === 'importacao_enriquecimento' && 'Importação'}
                            {log.acao === 'correcao_manual' && 'Correção'}
                            {log.acao === 'Solicitação de Enriquecimento' && 'Solicitação'}
                          </TableCell>
                          <TableCell className="text-xs">
                            {log.contribuinte_crc || 'Geral'}
                          </TableCell>
                          <TableCell className="text-xs text-muted-foreground">
                            {JSON.stringify(log.detalhes)}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>
        </Tabs>
      </div>

      {editingSugg && (
        <Dialog open onOpenChange={(o) => !o && setEditingSugg(null)}>
          <DialogContent className="sm:max-w-[450px]">
            <DialogHeader>
              <DialogTitle>Editar Sugestões</DialogTitle>
              <DialogDescription>
                Ajuste ou remova os números sugeridos para {editingSugg.Nome}.
              </DialogDescription>
            </DialogHeader>

            <div className="bg-slate-50 p-3 rounded text-xs text-slate-600 mb-2 border break-all">
              <strong>Original:</strong> {editingSugg.Telefones}
            </div>

            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1">
              {activeEditList.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  Nenhum número sugerido restante.
                </p>
              ) : (
                activeEditList.map((p: any, i: number) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input
                      value={p.val}
                      className="flex-1"
                      onChange={(e) => {
                        const newArr = [...activeEditList]
                        newArr[i] = { ...p, val: e.target.value }
                        setOverrides({ ...overrides, [editingSugg.CRC]: newArr })
                      }}
                    />
                    <Select
                      value={p.type}
                      onValueChange={(v) => {
                        const newArr = [...activeEditList]
                        newArr[i] = { ...p, type: v }
                        setOverrides({ ...overrides, [editingSugg.CRC]: newArr })
                      }}
                    >
                      <SelectTrigger className="w-[140px]">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="telefone_celular">Celular</SelectItem>
                        <SelectItem value="telefone_fixo">Fixo</SelectItem>
                        <SelectItem value="celular_conjuge">Cônjuge</SelectItem>
                        <SelectItem value="celular_pai">Pai</SelectItem>
                        <SelectItem value="celular_mae">Mãe</SelectItem>
                      </SelectContent>
                    </Select>
                    <Button
                      variant="ghost"
                      size="icon"
                      onClick={() => {
                        const newArr = [...activeEditList]
                        newArr.splice(i, 1)
                        setOverrides({ ...overrides, [editingSugg.CRC]: newArr })
                      }}
                    >
                      <XCircle className="w-4 h-4 text-destructive" />
                    </Button>
                  </div>
                ))
              )}
            </div>

            <DialogFooter className="mt-4">
              <Button onClick={() => setEditingSugg(null)}>Concluir Edição</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
