import { useEffect, useState, useMemo } from 'react'
import { useSearchParams, Link } from 'react-router-dom'
import { supabase } from '@/lib/supabase/client'
import { ArrowLeft, Upload, Download, Wand2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Checkbox } from '@/components/ui/checkbox'
import { useToast } from '@/hooks/use-toast'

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
  const [importing, setImporting] = useState(false)
  const { toast } = useToast()

  const loadLogs = async () => {
    const { data } = await supabase
      .from('logs_higienizacao')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
    setLogs(data || [])
  }

  const loadData = async () => {
    if (!carteiraId) return
    setLoading(true)

    const { data } = await supabase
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
        if (parsed.length > 0) {
          const existingVals = (Array.isArray(c.contatos) ? c.contatos : []).map(
            (ct: any) => ct.valor,
          )
          const newParsed = parsed.filter((p) => !existingVals.includes(p.val))

          if (newParsed.length > 0) {
            return {
              ...c,
              parsed: newParsed,
              sugestaoStr: newParsed
                .map((p) => `${p.val} (${p.type === 'telefone_fixo' ? 'Fixo' : 'Celular'})`)
                .join(' ; '),
            }
          }
        }
        return null
      })
      .filter(Boolean)
  }, [contribuintes])

  const handleApplyCorrections = async () => {
    if (selectedCrcs.length === 0) return

    const updates = suggestions.filter((s) => selectedCrcs.includes(s.CRC))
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
    loadData()
  }

  const handleExport = async () => {
    const { data: userData } = await supabase.auth.getUser()
    let csv = 'CRC,CPF_CNPJ\n'
    contribuintes.forEach((c) => {
      csv += `${c.CRC},"${c.CgcCpf || ''}"\n`
    })

    // Remove empty id insert since it auto-generates, just pass other fields
    await supabase.from('logs_higienizacao').insert({
      acao: 'exportacao_enriquecimento',
      detalhes: { carteira_id: carteiraId, total_registros: contribuintes.length },
      user_id: userData?.user?.id,
    })

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `exportacao_enriquecimento_${carteiraId}.csv`
    a.click()

    loadLogs()
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setImporting(true)
    const { data: userData } = await supabase.auth.getUser()
    const reader = new FileReader()
    reader.onload = async (evt) => {
      try {
        const text = evt.target?.result as string
        const lines = text.split('\n')
        let count = 0

        for (let i = 1; i < lines.length; i++) {
          if (!lines[i].trim()) continue
          const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim())
          if (cols.length >= 2 && cols[0]) {
            const crc = parseInt(cols[0])
            if (!isNaN(crc)) {
              const newContatos: any[] = []
              for (let j = 1; j < cols.length; j++) {
                const val = cols[j]
                if (!val) continue
                if (val.includes('@')) {
                  newContatos.push({ tipo: 'email', val })
                } else {
                  const p = parsePhones(val)
                  p.forEach((x) => newContatos.push({ tipo: x.type, val: x.val }))
                }
              }

              if (newContatos.length > 0) {
                count++
                for (const nc of newContatos) {
                  await supabase.from('contatos').insert({
                    contribuinte_crc: crc,
                    tipo: nc.tipo,
                    valor: nc.val,
                  })
                }
                await supabase.from('logs_higienizacao').insert({
                  contribuinte_crc: crc,
                  acao: 'importacao_enriquecimento',
                  detalhes: { adicionados: newContatos },
                  user_id: userData?.user?.id,
                })
              }
            }
          }
        }

        toast({
          title: 'Importação concluída',
          description: `${count} contribuintes enriquecidos com sucesso.`,
        })
        loadData()
      } catch (err) {
        toast({
          title: 'Erro',
          description: 'Falha ao processar o arquivo.',
          variant: 'destructive',
        })
      } finally {
        setImporting(false)
        if (e.target) e.target.value = ''
      }
    }
    reader.readAsText(file)
  }

  if (loading)
    return (
      <div className="p-8 text-center text-muted-foreground">
        Carregando dados para higienização...
      </div>
    )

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

      <div className="p-6 max-w-7xl mx-auto w-full flex-1 flex flex-col min-h-0">
        <Tabs defaultValue="correcoes" className="flex flex-col h-full">
          <TabsList className="grid w-full grid-cols-3 max-w-[600px] mb-4">
            <TabsTrigger value="correcoes">Correções Sugeridas</TabsTrigger>
            <TabsTrigger value="enriquecimento">Enriquecimento</TabsTrigger>
            <TabsTrigger value="historico">Histórico (Logs)</TabsTrigger>
          </TabsList>

          <TabsContent value="correcoes" className="flex-1 flex flex-col min-h-0">
            <div className="flex justify-between items-center mb-4">
              <p className="text-sm text-slate-600">
                O sistema identificou <strong>{suggestions.length}</strong> contatos legados que
                podem ser convertidos para o novo formato normalizado (Fixo/Celular).
              </p>
              <Button
                onClick={handleApplyCorrections}
                disabled={selectedCrcs.length === 0}
                className="bg-primary text-white"
              >
                Aplicar Selecionados ({selectedCrcs.length})
              </Button>
            </div>

            <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden flex-1 flex flex-col">
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10">
                    <TableRow>
                      <TableHead className="w-12">
                        <Checkbox
                          checked={
                            suggestions.length > 0 && selectedCrcs.length === suggestions.length
                          }
                          onCheckedChange={(c) =>
                            setSelectedCrcs(c ? suggestions.map((s) => s.CRC) : [])
                          }
                        />
                      </TableHead>
                      <TableHead>Contribuinte</TableHead>
                      <TableHead>Telefone Original</TableHead>
                      <TableHead>Correção Sugerida (Tipo)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {suggestions.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center p-8 text-muted-foreground">
                          Nenhuma correção sugerida encontrada.
                        </TableCell>
                      </TableRow>
                    ) : (
                      suggestions.map((s) => (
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
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="enriquecimento" className="flex-1 flex flex-col">
            <div className="bg-white p-8 rounded-lg border shadow-sm flex flex-col items-center justify-center text-center gap-6 h-full">
              <div className="max-w-md">
                <Wand2 className="w-12 h-12 mx-auto text-primary mb-4 opacity-80" />
                <h3 className="text-xl font-bold text-slate-800 mb-2">
                  Exportar e Importar Contatos
                </h3>
                <p className="text-slate-500 text-sm mb-6">
                  Exporte os cadastros para enriquecimento. O arquivo gerado conterá apenas CRC e
                  CPF/CNPJ. Depois, importe um arquivo CSV contendo os novos dados para enriquecer
                  sua carteira. O CSV importado deve seguir o padrão:{' '}
                  <code>CRC, Contato1, Contato2, Contato3...</code>.
                </p>
                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <Button variant="outline" className="w-full sm:w-auto" onClick={handleExport}>
                    <Download className="w-4 h-4 mr-2" /> Exportar para Enriquecimento
                  </Button>
                  <div className="relative w-full sm:w-auto">
                    <Button className="w-full bg-primary" disabled={importing}>
                      <Upload className="w-4 h-4 mr-2" />{' '}
                      {importing ? 'Importando...' : 'Importar Retorno'}
                    </Button>
                    <input
                      type="file"
                      accept=".csv"
                      className="absolute inset-0 opacity-0 cursor-pointer"
                      onChange={handleImport}
                      disabled={importing}
                    />
                  </div>
                </div>
              </div>
            </div>
          </TabsContent>

          <TabsContent value="historico" className="flex-1 flex flex-col min-h-0">
            <div className="bg-white border border-border rounded-lg shadow-sm overflow-hidden flex-1 flex flex-col">
              <div className="flex-1 overflow-auto">
                <Table>
                  <TableHeader className="bg-slate-50 sticky top-0 z-10">
                    <TableRow>
                      <TableHead>Data</TableHead>
                      <TableHead>Ação</TableHead>
                      <TableHead>Contribuinte (CRC)</TableHead>
                      <TableHead>Detalhes</TableHead>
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
    </div>
  )
}
