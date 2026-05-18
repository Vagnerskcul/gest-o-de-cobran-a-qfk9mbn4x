import { useEffect, useState, useMemo } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Wand2, Loader2, Pencil, XCircle, Plus } from 'lucide-react'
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
    const match11 = current.match(/^([1-9]{2}9[0-9]{8})(.*)$/)
    if (match11) {
      phones.push({ type: 'telefone_celular', val: match11[1] })
      current = match11[2]
      continue
    }
    const match10 = current.match(/^([1-9]{2}[2-8][0-9]{7})(.*)$/)
    if (match10) {
      phones.push({ type: 'telefone_fixo', val: match10[1] })
      current = match10[2]
      continue
    }
    const match9 = current.match(/^(9[0-9]{8})(.*)$/)
    if (match9) {
      phones.push({ type: 'telefone_celular', val: '14' + match9[1] })
      current = match9[2]
      continue
    }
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

function parseEmails(str: string | null) {
  if (!str) return []
  const matches = str.match(/([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9._-]+)/gi)
  if (!matches) return []
  return matches.map((e) => ({ type: 'email', val: e.toLowerCase() }))
}

export default function Higienizacao() {
  const [contribuintes, setContribuintes] = useState<any[]>([])
  const [logs, setLogs] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCrcs, setSelectedCrcs] = useState<number[]>([])
  const { toast } = useToast()

  const [carteirasOpts, setCarteirasOpts] = useState<any[]>([])
  const [selectedCarteira, setSelectedCarteira] = useState<string>('todas')
  const [filterTipo, setFilterTipo] = useState<string>('todos')

  const [overrides, setOverrides] = useState<Record<number, any[]>>({})
  const [editingSugg, setEditingSugg] = useState<any>(null)

  useEffect(() => {
    supabase
      .from('carteiras')
      .select('id, nome')
      .order('created_at', { ascending: false })
      .then(({ data }) => setCarteirasOpts(data || []))
  }, [])

  const loadLogs = async () => {
    const { data } = await supabase
      .from('logs_higienizacao')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    setLogs(data || [])
  }

  const loadData = async () => {
    setLoading(true)
    let query = supabase
      .from('carteira_debitos')
      .select(`
      carteira_id,
      Debitos_imoveis (
        Fisicos (
          Fisico_outros (
            Contribuintes ( CRC, Nome, Telefones, Email, CgcCpf, contatos (id, tipo, valor) )
          )
        )
      )
    `)
      .limit(5000)

    if (selectedCarteira !== 'todas') {
      query = query.eq('carteira_id', selectedCarteira)
    }

    const { data, error } = await query
    if (error) {
      console.error(error)
      toast({ title: 'Erro', description: 'Erro ao carregar dados.', variant: 'destructive' })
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
  }, [selectedCarteira])

  const suggestions = useMemo(() => {
    return contribuintes
      .map((c) => {
        const parsedPhones = parsePhones(c.Telefones)
        const parsedEmails = parseEmails(c.Email)
        const allParsed = [...parsedPhones, ...parsedEmails]

        const existingVals = (Array.isArray(c.contatos) ? c.contatos : []).map(
          (ct: any) => ct.valor,
        )

        let newParsed = overrides[c.CRC] || allParsed.filter((p) => !existingVals.includes(p.val))

        if (filterTipo === 'telefone') newParsed = newParsed.filter((p) => p.type !== 'email')
        if (filterTipo === 'email') newParsed = newParsed.filter((p) => p.type === 'email')

        const shouldShow = overrides[c.CRC] ? true : newParsed.length > 0

        if (shouldShow && newParsed.length > 0) {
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
                else if (lbl === 'email') lbl = 'E-mail'
                return `${p.val} (${lbl})`
              })
              .join(' ; '),
          }
        }
        return null
      })
      .filter(Boolean)
  }, [contribuintes, overrides, filterTipo])

  const handleApplyCorrections = async () => {
    if (selectedCrcs.length === 0) return

    const updates = suggestions.filter((s: any) => selectedCrcs.includes(s.CRC))
    const { data: userData } = await supabase.auth.getUser()

    for (const u of updates) {
      for (const p of u.parsed) {
        if (!p.val.trim()) continue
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
        detalhes: { original_tel: u.Telefones, original_email: u.Email, parsed: u.parsed },
        user_id: userData?.user?.id,
      })

      const hasPhone = u.parsed.some((p: any) => p.type !== 'email')
      const hasEmail = u.parsed.some((p: any) => p.type === 'email')

      const payload: any = {}
      if (hasPhone && u.Telefones) payload.Telefones = null
      if (hasEmail && u.Email) payload.Email = null

      if (Object.keys(payload).length > 0) {
        const { error } = await supabase.from('Contribuintes').update(payload).eq('CRC', u.CRC)
        if (error) console.error('Error updating Contribuintes', error)
      }
    }

    toast({ title: 'Sucesso', description: `${updates.length} correções aplicadas.` })
    setSelectedCrcs([])
    setOverrides({})
    loadData()
  }

  const activeEditList = editingSugg ? overrides[editingSugg.CRC] || editingSugg.parsed : []

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <Wand2 className="w-6 h-6 text-primary" />
            Higienização
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Corrija dados legados (Telefones e E-mails) validando e normalizando os contatos.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={selectedCarteira} onValueChange={setSelectedCarteira}>
            <SelectTrigger className="w-[200px] bg-white">
              <SelectValue placeholder="Todas as Carteiras" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todas">Todas as Carteiras</SelectItem>
              {carteirasOpts.map((c) => (
                <SelectItem key={c.id} value={c.id}>
                  {c.nome}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={filterTipo} onValueChange={setFilterTipo}>
            <SelectTrigger className="w-[150px] bg-white">
              <SelectValue placeholder="Tipo de Dado" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
              <SelectItem value="telefone">Telefones</SelectItem>
              <SelectItem value="email">E-mails</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="p-4 md:p-6 w-full flex-1 flex flex-col min-h-0">
        <Tabs defaultValue="correcoes" className="flex flex-col h-full w-full">
          <TabsList className="grid w-full grid-cols-2 max-w-[400px] mb-4">
            <TabsTrigger value="correcoes">Correções Sugeridas</TabsTrigger>
            <TabsTrigger value="historico">Histórico (Logs)</TabsTrigger>
          </TabsList>

          <TabsContent
            value="correcoes"
            className="flex-1 flex flex-col min-h-0 mt-0 data-[state=inactive]:hidden"
          >
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-4">
              <p className="text-sm text-slate-600 max-w-2xl">
                O sistema identificou <strong>{suggestions.length}</strong> contatos legados que
                podem ser convertidos para o novo formato.
              </p>
              <Button
                onClick={handleApplyCorrections}
                disabled={selectedCrcs.length === 0 || loading}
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
                      <TableHead className="w-[25%]">Contribuinte</TableHead>
                      <TableHead className="w-[30%]">Dados Originais</TableHead>
                      <TableHead className="w-[35%]">Correção Sugerida</TableHead>
                      <TableHead className="w-[10%]"></TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {loading ? (
                      <TableRow>
                        <TableCell colSpan={5} className="h-32 text-center">
                          <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                        </TableCell>
                      </TableRow>
                    ) : suggestions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center p-8 text-muted-foreground">
                          Nenhuma correção sugerida encontrada para os filtros aplicados.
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
                          <TableCell className="text-xs text-destructive break-all max-w-[250px]">
                            {s.Telefones ? <div>📞 {s.Telefones}</div> : null}
                            {s.Email ? <div className="mt-1">✉️ {s.Email}</div> : null}
                          </TableCell>
                          <TableCell className="text-xs text-emerald-600 font-bold max-w-[300px] break-words">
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
                          Nenhum registro encontrado.
                        </TableCell>
                      </TableRow>
                    ) : (
                      logs.map((log) => (
                        <TableRow key={log.id}>
                          <TableCell className="text-xs whitespace-nowrap">
                            {new Date(log.created_at).toLocaleString()}
                          </TableCell>
                          <TableCell className="text-xs font-medium">
                            {log.acao === 'correcao_manual' ? 'Correção' : log.acao}
                          </TableCell>
                          <TableCell className="text-xs">
                            {log.contribuinte_crc || 'Geral'}
                          </TableCell>
                          <TableCell
                            className="text-xs text-muted-foreground max-w-[400px] truncate"
                            title={JSON.stringify(log.detalhes)}
                          >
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
          <DialogContent className="sm:max-w-[500px]">
            <DialogHeader>
              <DialogTitle>Editar Contatos</DialogTitle>
              <DialogDescription>
                Ajuste, remova ou adicione múltiplos contatos para {editingSugg.Nome}.
              </DialogDescription>
            </DialogHeader>

            <div className="bg-slate-50 p-3 rounded text-xs text-slate-600 mb-2 border break-all space-y-1">
              {editingSugg.Telefones && (
                <div>
                  <strong>Original Tel:</strong> {editingSugg.Telefones}
                </div>
              )}
              {editingSugg.Email && (
                <div>
                  <strong>Original E-mail:</strong> {editingSugg.Email}
                </div>
              )}
            </div>

            <div className="space-y-3 max-h-[300px] overflow-y-auto pr-1 py-2">
              {activeEditList.length === 0 ? (
                <p className="text-xs text-muted-foreground italic">
                  Nenhum contato na lista. Clique em adicionar.
                </p>
              ) : (
                activeEditList.map((p: any, i: number) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input
                      value={p.val}
                      className="flex-1"
                      placeholder={p.type === 'email' ? 'email@exemplo.com' : '(00) 00000-0000'}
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
                        <SelectItem value="email">E-mail</SelectItem>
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

            <DialogFooter className="mt-4 flex justify-between sm:justify-between items-center w-full">
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  const newArr = [...activeEditList, { type: 'telefone_celular', val: '' }]
                  setOverrides({ ...overrides, [editingSugg.CRC]: newArr })
                }}
              >
                <Plus className="w-4 h-4 mr-2" /> Adicionar
              </Button>
              <Button onClick={() => setEditingSugg(null)}>Concluir</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      )}
    </div>
  )
}
