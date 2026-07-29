import { useState, useEffect } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useToast } from '@/hooks/use-toast'

export function ImportDialog({ dialog, contribuintes, onClose, onSuccess }: any) {
  const [mapping, setMapping] = useState<Record<string, string>>({})
  const [importing, setImporting] = useState(false)
  const { toast } = useToast()

  useEffect(() => {
    const initMap: Record<string, string> = {}
    dialog.headers.forEach((h: string) => {
      const upper = h.toUpperCase()
      if (upper.includes('MAE') || upper.includes('MÃE')) initMap[h] = 'celular_mae'
      else if (upper.includes('PAI')) initMap[h] = 'celular_pai'
      else if (upper.includes('CONJUGE') || upper.includes('CÔNJUGE'))
        initMap[h] = 'celular_conjuge'
      else if (upper.includes('IRMAO') || upper.includes('IRMÃO') || upper.includes('IRMA'))
        initMap[h] = 'celular_irmao'
      else if (upper.includes('FILHO') || upper.includes('FILHA')) initMap[h] = 'celular_filho'
      else if (upper.includes('SOCIO') || upper.includes('SÓCIO')) initMap[h] = 'celular_socio'
      else if (upper.includes('CELULAR')) initMap[h] = 'telefone_celular'
      else if (upper.includes('FIXO') || upper.includes('TELEFONE')) initMap[h] = 'telefone_fixo'
      else if (upper.includes('EMAIL') || upper.includes('E-MAIL')) initMap[h] = 'email'
      else if (upper.includes('CPF') || upper.includes('CNPJ'))
        initMap[h] = 'identificador_cpf_cnpj'
      else if (upper.includes('CRC')) initMap[h] = 'identificador_crc'
      else initMap[h] = 'ignorar'
    })
    setMapping(initMap)
  }, [dialog])

  const confirmImport = async () => {
    const hasId = Object.values(mapping).some(
      (v) => v === 'identificador_crc' || v === 'identificador_cpf_cnpj',
    )
    if (!hasId)
      return toast({
        title: 'Erro',
        description: 'Selecione a coluna Identificador (CRC ou CPF/CNPJ).',
        variant: 'destructive',
      })

    setImporting(true)
    try {
      const { data: user } = await supabase.auth.getUser()
      let count = 0
      const cleanStr = (s: string) => s.replace(/\D/g, '')

      const rowLookups: { idVal: string; idType: string; contatos: any[] }[] = []

      for (const row of dialog.rows) {
        let idVal = '',
          idType = ''
        const contatos: any[] = []

        dialog.headers.forEach((h: string, i: number) => {
          const m = mapping[h],
            val = row[i]
          if (!val || m === 'ignorar') return
          if (m.startsWith('identificador_')) {
            idVal = val
            idType = m
          } else contatos.push({ tipo: m, valor: val })
        })

        if (idVal && contatos.length > 0) {
          rowLookups.push({ idVal, idType, contatos })
        }
      }

      const crcsToFetch = rowLookups
        .filter((r) => r.idType === 'identificador_crc' && !isNaN(Number(r.idVal)))
        .map((r) => Number(r.idVal))
      const cpfsToFetch = rowLookups
        .filter((r) => r.idType === 'identificador_cpf_cnpj')
        .map((r) => cleanStr(r.idVal))
        .filter(Boolean)

      let dbContribuintes: { CRC: number; CgcCpf: string | null }[] = []

      if (crcsToFetch.length > 0) {
        for (let i = 0; i < crcsToFetch.length; i += 500) {
          const chunk = crcsToFetch.slice(i, i + 500)
          const { data: cData } = await supabase
            .from('Contribuintes')
            .select('CRC, CgcCpf')
            .in('CRC', chunk)
          if (cData) dbContribuintes.push(...cData)
        }
      }

      if (cpfsToFetch.length > 0) {
        for (let i = 0; i < cpfsToFetch.length; i += 500) {
          const chunk = cpfsToFetch.slice(i, i + 500)
          const { data: cpfData } = await supabase
            .from('Contribuintes')
            .select('CRC, CgcCpf')
            .in('CgcCpf', chunk)
          if (cpfData) dbContribuintes.push(...cpfData)
        }
      }

      const allContribs = [...(contribuintes || []), ...dbContribuintes]

      const contatosToInsert: any[] = []
      const logsToInsert: any[] = []

      for (const { idVal, idType, contatos } of rowLookups) {
        const c = allContribs.find((x: any) =>
          idType === 'identificador_crc'
            ? x.CRC?.toString() === idVal || Number(x.CRC) === Number(idVal)
            : cleanStr(x.CgcCpf || '') === cleanStr(idVal),
        )

        if (c) {
          for (const ct of contatos) {
            contatosToInsert.push({
              contribuinte_crc: c.CRC,
              tipo: ct.tipo,
              valor: ct.valor,
            })
          }

          logsToInsert.push({
            contribuinte_crc: c.CRC,
            acao: 'importacao_enriquecimento',
            detalhes: { adicionados: contatos, processo_id: dialog.process.id },
            user_id: user?.user?.id,
          })

          count++
        }
      }

      if (contatosToInsert.length > 0) {
        for (let i = 0; i < contatosToInsert.length; i += 500) {
          await supabase.from('contatos').insert(contatosToInsert.slice(i, i + 500))
        }
      }

      if (logsToInsert.length > 0) {
        for (let i = 0; i < logsToInsert.length; i += 500) {
          await supabase.from('logs_higienizacao').insert(logsToInsert.slice(i, i + 500))
        }
      }

      await supabase
        .from('processos_enriquecimento')
        .update({ status: 'Concluído' })
        .eq('id', dialog.process.id)

      toast({ title: 'Sucesso', description: `${count} registros enriquecidos.` })
      onSuccess()
      onClose()
    } catch (err) {
      console.error('Erro ao importar enriquecimento:', err)
      toast({
        title: 'Erro',
        description: 'Falha ao processar a importação de dados.',
        variant: 'destructive',
      })
    } finally {
      setImporting(false)
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-[98vw] w-[98vw] h-[95vh] max-h-[95vh] flex flex-col p-4 md:p-6">
        <DialogHeader>
          <DialogTitle>Mapear Colunas para Importação</DialogTitle>
          <DialogDescription>
            Relacione as colunas do CSV com os campos do sistema.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-auto border rounded-md w-full">
          <Table className="w-full">
            <TableHeader className="bg-slate-50 sticky top-0 z-10 shadow-sm">
              <TableRow>
                <TableHead className="w-[30%]">Coluna CSV</TableHead>
                <TableHead className="w-[40%]">Exemplo (Linha 1)</TableHead>
                <TableHead className="w-[30%]">Mapear Para</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {dialog.headers.map((h: string, i: number) => (
                <TableRow key={i}>
                  <TableCell className="font-medium">{h}</TableCell>
                  <TableCell className="text-muted-foreground break-all max-w-[300px]">
                    {dialog.rows[0]?.[i] || '-'}
                  </TableCell>
                  <TableCell>
                    <Select
                      value={mapping[h] || 'ignorar'}
                      onValueChange={(v) => setMapping((m) => ({ ...m, [h]: v }))}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="ignorar">Ignorar</SelectItem>
                        <SelectItem value="identificador_crc">Identificador (CRC)</SelectItem>
                        <SelectItem value="identificador_cpf_cnpj">
                          Identificador (CPF/CNPJ)
                        </SelectItem>
                        <SelectItem value="telefone_celular">Celular Contribuinte</SelectItem>
                        <SelectItem value="telefone_fixo">Fixo</SelectItem>
                        <SelectItem value="email">E-mail</SelectItem>
                        <SelectItem value="celular_conjuge">Celular Cônjuge</SelectItem>
                        <SelectItem value="celular_pai">Celular Pai</SelectItem>
                        <SelectItem value="celular_mae">Celular Mãe</SelectItem>
                        <SelectItem value="celular_filho">Celular Filho(a)</SelectItem>
                        <SelectItem value="celular_irmao">Celular Irmão/Irmã</SelectItem>
                        <SelectItem value="celular_socio">Celular Sócio</SelectItem>
                        <SelectItem value="outro">Outro</SelectItem>
                      </SelectContent>
                    </Select>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={importing}>
            Cancelar
          </Button>
          <Button onClick={confirmImport} disabled={importing}>
            {importing ? 'Importando...' : 'Confirmar'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
