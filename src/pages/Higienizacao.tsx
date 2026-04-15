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

function getSuggestion(tel: string | null) {
  if (!tel || typeof tel !== 'string') return null
  const digits = tel.replace(/\D/g, '')
  if (digits.length === 0) return null

  if (digits.length >= 20) {
    const half = Math.floor(digits.length / 2)
    return digits.slice(0, half) + ' ; ' + digits.slice(half)
  }

  if (digits.length === 8) return '149' + digits
  if (digits.length === 9) return '14' + digits

  if (digits.length === 10 && digits.startsWith('14')) {
    return '149' + digits.slice(2)
  }

  return null
}

export default function Higienizacao() {
  const [searchParams] = useSearchParams()
  const carteiraId = searchParams.get('carteiraId')
  const [contribuintes, setContribuintes] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [selectedCrcs, setSelectedCrcs] = useState<number[]>([])
  const [importing, setImporting] = useState(false)
  const { toast } = useToast()

  const loadData = async () => {
    if (!carteiraId) return
    setLoading(true)

    const { data } = await supabase
      .from('carteira_debitos')
      .select(`
        Debitos_imoveis (
          Fisicos (
            Fisico_outros (
              Contribuintes ( CRC, Nome, Telefones, Email, CgcCpf )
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
    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [carteiraId])

  const suggestions = useMemo(() => {
    return contribuintes
      .map((c) => {
        const sg = getSuggestion(c.Telefones)
        return sg ? { ...c, sugestao: sg } : null
      })
      .filter(Boolean)
  }, [contribuintes])

  const handleApplyCorrections = async () => {
    if (selectedCrcs.length === 0) return

    const updates = suggestions.filter((s) => selectedCrcs.includes(s.CRC))

    for (const u of updates) {
      await supabase.from('Contribuintes').update({ Telefones: u.sugestao }).eq('CRC', u.CRC)
    }

    toast({ title: 'Sucesso', description: `${updates.length} correções aplicadas.` })
    setSelectedCrcs([])
    loadData()
  }

  const handleExport = () => {
    const faltantes = contribuintes.filter(
      (c) => !c.Telefones || c.Telefones.trim() === '' || !c.Email || c.Email.trim() === '',
    )
    let csv = 'CRC,Nome,CgcCpf,Telefones,Email\n'
    faltantes.forEach((c) => {
      csv += `${c.CRC},"${c.Nome || ''}","${c.CgcCpf || ''}","${c.Telefones || ''}","${c.Email || ''}"\n`
    })
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `exportacao_enriquecimento_${carteiraId}.csv`
    a.click()
  }

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setImporting(true)
    const reader = new FileReader()
    reader.onload = async (evt) => {
      try {
        const text = evt.target?.result as string
        const lines = text.split('\n')
        const updates = []

        for (let i = 1; i < lines.length; i++) {
          if (!lines[i].trim()) continue
          const cols = lines[i].split(',').map((c) => c.replace(/^"|"$/g, '').trim())
          if (cols.length >= 1 && cols[0]) {
            const crc = parseInt(cols[0])
            if (!isNaN(crc)) {
              const tels = [cols[1], cols[2], cols[3]].filter(Boolean).join(' ; ')
              const emails = [cols[4], cols[5], cols[6]].filter(Boolean).join(' ; ')
              if (tels || emails) updates.push({ crc, tels, emails })
            }
          }
        }

        for (const u of updates) {
          await supabase
            .from('Contribuintes')
            .update({ Telefones: u.tels, Email: u.emails })
            .eq('CRC', u.crc)
        }

        toast({
          title: 'Importação concluída',
          description: `${updates.length} cadastros atualizados com sucesso.`,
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
            Identifique e corrija inconsistências nos contatos ou importe dados enriquecidos de
            bases externas.
          </p>
        </div>
      </div>

      <div className="p-6 max-w-7xl mx-auto w-full flex-1 flex flex-col min-h-0">
        <Tabs defaultValue="correcoes" className="flex flex-col h-full">
          <TabsList className="grid w-full grid-cols-2 max-w-md mb-4">
            <TabsTrigger value="correcoes">Correções Sugeridas</TabsTrigger>
            <TabsTrigger value="enriquecimento">Enriquecimento de Dados</TabsTrigger>
          </TabsList>

          <TabsContent value="correcoes" className="flex-1 flex flex-col min-h-0">
            <div className="flex justify-between items-center mb-4">
              <p className="text-sm text-slate-600">
                O sistema identificou <strong>{suggestions.length}</strong> telefones com padrões
                incorretos (ex: telefones duplos, sem DDD 14 ou sem o dígito 9).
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
                  <TableHeader className="bg-slate-50 sticky top-0">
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
                      <TableHead>Correção Sugerida</TableHead>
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
                          <TableCell className="text-xs text-destructive">{s.Telefones}</TableCell>
                          <TableCell className="text-xs text-emerald-600 font-bold">
                            {s.sugestao}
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
                  Exporte os cadastros que possuem dados incompletos para buscar em outras bases.
                  Depois, importe um arquivo CSV contendo os novos dados para enriquecer sua
                  carteira. O CSV importado deve seguir o padrão:{' '}
                  <code>CRC, Tel1, Tel2, Tel3, Email1, Email2, Email3</code>.
                </p>
                <div className="flex flex-col sm:flex-row gap-4 justify-center">
                  <Button variant="outline" className="w-full sm:w-auto" onClick={handleExport}>
                    <Download className="w-4 h-4 mr-2" /> Exportar Faltantes
                  </Button>
                  <div className="relative w-full sm:w-auto">
                    <Button className="w-full bg-primary" disabled={importing}>
                      <Upload className="w-4 h-4 mr-2" />{' '}
                      {importing ? 'Importando...' : 'Importar Enriquecimento'}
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
        </Tabs>
      </div>
    </div>
  )
}
