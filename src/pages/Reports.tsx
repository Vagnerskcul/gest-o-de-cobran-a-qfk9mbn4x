import { useState, useEffect } from 'react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { supabase } from '@/lib/supabase/client'
import { Loader2, Download, Filter, BarChart3, Wallet, Users } from 'lucide-react'
import { format } from 'date-fns'

export default function Reports() {
  const [loading, setLoading] = useState(false)
  const [data, setData] = useState<any>({
    por_carteira: [],
    por_usuario: [],
    por_periodo: [],
  })

  const [startDate, setStartDate] = useState<string>('')
  const [endDate, setEndDate] = useState<string>('')

  const loadData = async () => {
    setLoading(true)
    try {
      const { data: res, error } = await (supabase.rpc as any)('get_arrecadacao_reports', {
        p_start_date: startDate || null,
        p_end_date: endDate || null,
      })

      if (error) throw error
      if (res) setData(res)
    } catch (err) {
      console.error(err)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const formatCurrency = (val: number) =>
    new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(val || 0)

  const downloadCSV = (rows: any[], filename: string) => {
    if (!rows.length) return
    const headers = Object.keys(rows[0])
    const csvContent = [
      headers.join(';'),
      ...rows.map((row) => headers.map((h) => `"${String(row[h]).replace(/"/g, '""')}"`).join(';')),
    ].join('\n')

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `${filename}.csv`
    link.click()
  }

  return (
    <div className="p-6 max-w-6xl mx-auto w-full flex flex-col h-full overflow-y-auto">
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold text-foreground flex items-center gap-2">
            <BarChart3 className="w-6 h-6 text-primary" />
            Relatórios de Arrecadação
          </h1>
          <p className="text-muted-foreground mt-1">
            Analise a performance de cobrança e recebimentos.
          </p>
        </div>
      </div>

      <Card className="mb-6 border-primary/20 shadow-sm">
        <CardContent className="p-4 flex flex-wrap items-end gap-4">
          <div className="space-y-1">
            <Label className="text-xs">Data Inicial</Label>
            <Input
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-9 w-40"
            />
          </div>
          <div className="space-y-1">
            <Label className="text-xs">Data Final</Label>
            <Input
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-9 w-40"
            />
          </div>
          <Button onClick={loadData} disabled={loading} className="h-9">
            {loading ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Filter className="w-4 h-4 mr-2" />
            )}
            Filtrar
          </Button>
          <div className="flex-1" />
          <div className="text-sm font-semibold flex items-center gap-2 bg-muted px-4 py-2 rounded-md">
            <span>Total no Período:</span>
            <span className="text-emerald-600 text-lg">
              {formatCurrency(
                data.por_carteira.reduce(
                  (acc: number, item: any) => acc + (item.total_arrecadado || 0),
                  0,
                ),
              )}
            </span>
          </div>
        </CardContent>
      </Card>

      <Tabs defaultValue="carteira" className="w-full flex-1 flex flex-col">
        <TabsList className="w-full max-w-md grid grid-cols-3 mb-4">
          <TabsTrigger value="carteira">Por Carteira</TabsTrigger>
          <TabsTrigger value="usuario">Por Usuário</TabsTrigger>
          <TabsTrigger value="periodo">Por Período</TabsTrigger>
        </TabsList>

        <TabsContent value="carteira" className="flex-1 mt-0">
          <Card className="h-full flex flex-col shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between py-4 bg-slate-50 border-b">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Wallet className="w-4 h-4" /> Arrecadação por Carteira
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => downloadCSV(data.por_carteira, 'arrecadacao_carteiras')}
                disabled={data.por_carteira.length === 0}
              >
                <Download className="w-4 h-4 mr-2" /> Exportar CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-auto">
              <Table>
                <TableHeader className="bg-slate-100/50 sticky top-0">
                  <TableRow>
                    <TableHead>Nome da Carteira</TableHead>
                    <TableHead className="w-[300px] text-right">Valor Arrecadado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.por_carteira.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center h-24 text-muted-foreground">
                        Nenhum dado encontrado para o período.
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.por_carteira.map((item: any, i: number) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{item.carteira_nome}</TableCell>
                        <TableCell className="text-right text-emerald-600 font-semibold">
                          {formatCurrency(item.total_arrecadado)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="usuario" className="flex-1 mt-0">
          <Card className="h-full flex flex-col shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between py-4 bg-slate-50 border-b">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <Users className="w-4 h-4" /> Arrecadação por Responsável
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => downloadCSV(data.por_usuario, 'arrecadacao_usuarios')}
                disabled={data.por_usuario.length === 0}
              >
                <Download className="w-4 h-4 mr-2" /> Exportar CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-auto">
              <Table>
                <TableHeader className="bg-slate-100/50 sticky top-0">
                  <TableRow>
                    <TableHead>Responsável (Usuário)</TableHead>
                    <TableHead className="w-[300px] text-right">Valor Arrecadado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.por_usuario.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center h-24 text-muted-foreground">
                        Nenhum dado encontrado para o período.
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.por_usuario.map((item: any, i: number) => (
                      <TableRow key={i}>
                        <TableCell className="font-medium">{item.user_name}</TableCell>
                        <TableCell className="text-right text-emerald-600 font-semibold">
                          {formatCurrency(item.total_arrecadado)}
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="periodo" className="flex-1 mt-0">
          <Card className="h-full flex flex-col shadow-sm">
            <CardHeader className="flex flex-row items-center justify-between py-4 bg-slate-50 border-b">
              <CardTitle className="text-sm font-medium flex items-center gap-2">
                <BarChart3 className="w-4 h-4" /> Arrecadação por Mês
              </CardTitle>
              <Button
                variant="outline"
                size="sm"
                className="h-8"
                onClick={() => downloadCSV(data.por_periodo, 'arrecadacao_mes')}
                disabled={data.por_periodo.length === 0}
              >
                <Download className="w-4 h-4 mr-2" /> Exportar CSV
              </Button>
            </CardHeader>
            <CardContent className="p-0 flex-1 overflow-auto">
              <Table>
                <TableHeader className="bg-slate-100/50 sticky top-0">
                  <TableRow>
                    <TableHead>Mês / Ano</TableHead>
                    <TableHead className="w-[300px] text-right">Valor Arrecadado</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data.por_periodo.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={2} className="text-center h-24 text-muted-foreground">
                        Nenhum dado encontrado para o período.
                      </TableCell>
                    </TableRow>
                  ) : (
                    data.por_periodo.map((item: any, i: number) => {
                      const [year, month] = item.periodo.split('-')
                      const dateObj = new Date(Number(year), Number(month) - 1)
                      const displayMonth = isNaN(dateObj.getTime())
                        ? item.periodo
                        : format(dateObj, 'MMMM / yyyy')
                      return (
                        <TableRow key={i}>
                          <TableCell className="font-medium capitalize">{displayMonth}</TableCell>
                          <TableCell className="text-right text-emerald-600 font-semibold">
                            {formatCurrency(item.total_arrecadado)}
                          </TableCell>
                        </TableRow>
                      )
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  )
}
