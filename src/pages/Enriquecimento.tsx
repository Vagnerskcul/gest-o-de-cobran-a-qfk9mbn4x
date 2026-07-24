import { useEffect, useState, useMemo, useCallback } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Database, Loader2, Search, ChevronLeft, ChevronRight, Pencil } from 'lucide-react'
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
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { EnriquecimentoManager } from '@/components/EnriquecimentoManager'
import { ContatoEditor } from '@/components/ContatoEditor'
import { fetchContribuintes, type ContribuinteWithContatos } from '@/services/contribuintes'

const PAGE_SIZE = 50

export default function Enriquecimento() {
  const [contribuintes, setContribuintes] = useState<ContribuinteWithContatos[]>([])
  const [loading, setLoading] = useState(true)
  const [page, setPage] = useState(1)
  const [totalCount, setTotalCount] = useState(0)
  const [searchInput, setSearchInput] = useState('')
  const [searchTerm, setSearchTerm] = useState('')
  const [carteirasOpts, setCarteirasOpts] = useState<any[]>([])
  const [selectedCarteira, setSelectedCarteira] = useState('todas')
  const [filterTipo, setFilterTipo] = useState('todos')
  const [editing, setEditing] = useState<ContribuinteWithContatos | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setSearchTerm(searchInput)
      setPage(1)
    }, 400)
    return () => clearTimeout(t)
  }, [searchInput])

  useEffect(() => {
    supabase
      .from('carteiras')
      .select('id, nome')
      .order('created_at', { ascending: false })
      .then(({ data }) => setCarteirasOpts(data || []))
  }, [])

  const loadData = useCallback(async () => {
    setLoading(true)
    const result = await fetchContribuintes(page, PAGE_SIZE, searchTerm, selectedCarteira)
    setContribuintes(result.data || [])
    setTotalCount(result.count)
    setLoading(false)
  }, [page, searchTerm, selectedCarteira])

  useEffect(() => {
    loadData()
  }, [loadData])

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE))

  const filtered = useMemo(() => {
    if (filterTipo === 'todos') return contribuintes
    return contribuintes.filter((c) => {
      const contatos = c.contatos || []
      const hasPhone = contatos.some(
        (ct) => ct.tipo.includes('telefone') || ct.tipo.includes('celular'),
      )
      const hasEmail = contatos.some((ct) => ct.tipo === 'email')
      if (filterTipo === 'telefone') return !hasPhone
      if (filterTipo === 'email') return !hasEmail
      return true
    })
  }, [contribuintes, filterTipo])

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB] w-full">
      <div className="bg-white border-b border-border p-6 shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <Database className="w-6 h-6 text-primary" /> Enriquecimento
          </h2>
          <p className="text-muted-foreground mt-1 text-sm">
            Gerencie dados complementares (Telefones e E-mails) para os contribuintes.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Buscar por nome, CPF..."
              className="pl-8 w-[220px] bg-white"
            />
          </div>
          <Select
            value={selectedCarteira}
            onValueChange={(v) => {
              setSelectedCarteira(v)
              setPage(1)
            }}
          >
            <SelectTrigger className="w-[180px] bg-white">
              <SelectValue placeholder="Carteira" />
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
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="todos">Todos</SelectItem>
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
              Contribuintes ({totalCount} total
              {filtered.length !== contribuintes.length ? `, ${filtered.length} filtrados` : ''})
            </h3>
          </div>
          <div className="flex-1 overflow-auto">
            <Table>
              <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
                <TableRow>
                  <TableHead>Contribuinte</TableHead>
                  <TableHead>CPF/CNPJ</TableHead>
                  <TableHead>Contatos</TableHead>
                  <TableHead className="w-12"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading ? (
                  <TableRow>
                    <TableCell colSpan={4} className="h-32 text-center">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-primary" />
                    </TableCell>
                  </TableRow>
                ) : filtered.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={4} className="text-center p-8 text-muted-foreground">
                      Nenhum contribuinte encontrado.
                    </TableCell>
                  </TableRow>
                ) : (
                  filtered.map((c) => {
                    const contatos = c.contatos || []
                    const hasPhone = contatos.some(
                      (ct) => ct.tipo.includes('telefone') || ct.tipo.includes('celular'),
                    )
                    const hasEmail = contatos.some((ct) => ct.tipo === 'email')
                    return (
                      <TableRow key={c.CRC}>
                        <TableCell className="font-medium text-xs">
                          {c.Nome || 'Sem nome'}
                        </TableCell>
                        <TableCell className="text-xs">{c.CgcCpf || 'N/I'}</TableCell>
                        <TableCell>
                          <div className="flex gap-1 flex-wrap items-center">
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
                            {hasPhone && hasEmail && (
                              <Badge variant="default" className="text-[10px]">
                                Completo
                              </Badge>
                            )}
                            {contatos.length > 0 && (
                              <span className="text-[10px] text-muted-foreground ml-1">
                                {contatos.length} contato(s)
                              </span>
                            )}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Button variant="ghost" size="sm" onClick={() => setEditing(c)}>
                            <Pencil className="w-4 h-4 text-slate-500" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    )
                  })
                )}
              </TableBody>
            </Table>
          </div>
          <div className="p-3 border-t flex items-center justify-between bg-slate-50">
            <span className="text-xs text-muted-foreground">
              Página {page} de {totalPages}
            </span>
            <div className="flex gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page <= 1 || loading}
                onClick={() => setPage((p) => p - 1)}
              >
                <ChevronLeft className="w-4 h-4" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={page >= totalPages || loading}
                onClick={() => setPage((p) => p + 1)}
              >
                <ChevronRight className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>

        <div className="w-full lg:w-1/3 bg-white p-4 md:p-6 rounded-lg border shadow-sm flex flex-col min-h-0">
          <EnriquecimentoManager
            carteiraId={selectedCarteira}
            contribuintes={filtered}
            onLogAdded={loadData}
          />
        </div>
      </div>

      <ContatoEditor contribuinte={editing} onClose={() => setEditing(null)} onSaved={loadData} />
    </div>
  )
}
