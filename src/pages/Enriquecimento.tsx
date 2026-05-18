import { useEffect, useState, useMemo } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Database, Loader2 } from 'lucide-react'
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
import { EnriquecimentoManager } from '@/components/EnriquecimentoManager'
import { Badge } from '@/components/ui/badge'

export default function Enriquecimento() {
  const [contribuintes, setContribuintes] = useState<any[]>([])
  const [loading, setLoading] = useState(true)

  const [carteirasOpts, setCarteirasOpts] = useState<any[]>([])
  const [selectedCarteira, setSelectedCarteira] = useState<string>('todas')
  const [filterTipo, setFilterTipo] = useState<string>('todos')

  useEffect(() => {
    supabase
      .from('carteiras')
      .select('id, nome')
      .order('created_at', { ascending: false })
      .then(({ data }) => setCarteirasOpts(data || []))
  }, [])

  const loadData = async () => {
    setLoading(true)
    let query = supabase
      .from('carteira_debitos')
      .select(`
      carteira_id,
      Debitos_imoveis (
        Fisicos (
          Fisico_outros (
            Contribuintes ( CRC, Nome, CgcCpf, contatos (id, tipo, valor) )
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
    setLoading(false)
  }

  useEffect(() => {
    loadData()
  }, [selectedCarteira])

  const filteredContribuintes = useMemo(() => {
    return contribuintes.filter((c) => {
      const contatos = Array.isArray(c.contatos) ? c.contatos : []
      const hasPhone = contatos.some(
        (ct) => ct.tipo.includes('telefone') || ct.tipo.includes('celular'),
      )
      const hasEmail = contatos.some((ct) => ct.tipo === 'email')

      const needsPhone = !hasPhone
      const needsEmail = !hasEmail

      if (!needsPhone && !needsEmail) return false // Já enriquecido

      if (filterTipo === 'telefone') return needsPhone
      if (filterTipo === 'email') return needsEmail
      return needsPhone || needsEmail
    })
  }, [contribuintes, filterTipo])

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <Database className="w-6 h-6 text-primary" />
            Enriquecimento
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Gerencie e importe dados complementares (Telefones e E-mails) para os contribuintes.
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
              <SelectValue placeholder="Faltando..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Qualquer dado</SelectItem>
              <SelectItem value="telefone">Sem Telefone</SelectItem>
              <SelectItem value="email">Sem E-mail</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="p-4 md:p-6 flex-1 flex flex-col lg:flex-row gap-6 min-h-0">
        <div className="w-full lg:w-2/3 bg-white border border-border rounded-lg shadow-sm flex flex-col min-h-0">
          <div className="p-4 border-b bg-slate-50">
            <h3 className="font-medium text-sm">
              Contribuintes que necessitam de dados ({filteredContribuintes.length})
            </h3>
          </div>
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                <TableRow>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={3} className="h-32 text-center">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                    </TableCell>
                  </TableRow>
                ) : filteredContribuintes.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={3} className="text-center p-8 text-muted-foreground">
                      Nenhum contribuinte necessita de enriquecimento para o filtro atual.
                    </TableCell>
                  </TableRow>
                ) : (
                  filteredContribuintes.slice(0, 100).map((c) => {
                    const contatos = Array.isArray(c.contatos) ? c.contatos : []
                    const hasPhone = contatos.some(
                      (ct) => ct.tipo.includes('telefone') || ct.tipo.includes('celular'),
                    )
                    const hasEmail = contatos.some((ct) => ct.tipo === 'email')

                    return (
                      <TableRow key={c.CRC}>
                        <TableCell className="font-medium text-xs">{c.Nome}</TableCell>
                        <TableCell className="text-xs">{c.CgcCpf || 'N/I'}</TableCell>
                        <TableCell>
                          <div className="flex gap-2">
                            {!hasPhone && (
                              <Badge variant="destructive" className="text-[10px]">
                                Sem Telefone
                              </Badge>
                            )}
                            {!hasEmail && (
                              <Badge
                                variant="outline"
                                className="text-[10px] text-amber-600 border-amber-600"
                              >
                                Sem E-mail
                              </Badge>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
                {filteredContribuintes.length > 100 && (
                  <TableRow>
                    <TableCell
                      colSpan={3}
                      className="text-center p-4 text-xs text-muted-foreground bg-slate-50/50"
                    >
                      Mostrando os primeiros 100 registros. Exporte os dados para visualizar a lista
                      completa.
                    </TableCell>
                  </TableRow>
                )}
              </TableBody>
            </Table>
          </div>
        </div>

        <div className="w-full lg:w-1/3 bg-white p-4 md:p-6 rounded-lg border shadow-sm flex flex-col min-h-0">
          <EnriquecimentoManager
            carteiraId={selectedCarteira}
            contribuintes={filteredContribuintes}
            onLogAdded={loadData}
          />
        </div>
      </div>
    </div>
  )
}
