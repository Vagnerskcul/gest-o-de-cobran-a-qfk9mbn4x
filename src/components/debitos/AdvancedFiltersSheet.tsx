import { useState, useEffect } from 'react'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetFooter,
} from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Separator } from '@/components/ui/separator'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

export interface FiltersState {
  inscricao: string
  nome: string
  cgccpf: string
  crc: string
  tributo: string
  exercicio: string
  vlrMin: string
  vlrMax: string
  endereco?: string
  cep?: string
  bairro?: string
  loteamento?: string
  matricula?: string
  quadra?: string
  lotes?: string
  tipoContribuinte?: string
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  filters: FiltersState
  setFilters: (f: FiltersState) => void
}

export function AdvancedFiltersSheet({ open, onOpenChange, filters, setFilters }: Props) {
  const [temp, setTemp] = useState<FiltersState>(filters)

  useEffect(() => {
    setTemp(filters)
  }, [filters, open])

  const apply = () => {
    setFilters(temp)
    onOpenChange(false)
  }

  const clear = () => {
    const empty = {
      inscricao: '',
      nome: '',
      cgccpf: '',
      crc: '',
      tributo: '',
      exercicio: '',
      vlrMin: '',
      vlrMax: '',
      endereco: '',
      cep: '',
      bairro: '',
      loteamento: '',
      matricula: '',
      quadra: '',
      lotes: '',
      tipoContribuinte: 'todos',
    }
    setTemp(empty)
    setFilters(empty)
    onOpenChange(false)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-[400px] sm:w-[540px] overflow-y-auto">
        <SheetHeader>
          <SheetTitle>Filtros Avançados</SheetTitle>
          <SheetDescription>Refine sua busca combinando múltiplos campos.</SheetDescription>
        </SheetHeader>
        <div className="py-6 space-y-4">
          <div className="space-y-2">
            <h4 className="font-medium text-sm text-primary">Físico (Imóvel)</h4>
            <Input
              placeholder="Inscrição"
              value={temp.inscricao}
              onChange={(e) => setTemp({ ...temp, inscricao: e.target.value })}
            />
            <Input
              placeholder="Endereço"
              value={temp.endereco || ''}
              onChange={(e) => setTemp({ ...temp, endereco: e.target.value })}
            />
            <div className="flex gap-2">
              <Input
                placeholder="CEP"
                value={temp.cep || ''}
                onChange={(e) => setTemp({ ...temp, cep: e.target.value })}
              />
              <Input
                placeholder="Bairro"
                value={temp.bairro || ''}
                onChange={(e) => setTemp({ ...temp, bairro: e.target.value })}
              />
            </div>
            <div className="flex gap-2">
              <Input
                placeholder="Loteamento"
                value={temp.loteamento || ''}
                onChange={(e) => setTemp({ ...temp, loteamento: e.target.value })}
              />
              <Input
                placeholder="Matrícula"
                value={temp.matricula || ''}
                onChange={(e) => setTemp({ ...temp, matricula: e.target.value })}
              />
            </div>
          </div>
          <Separator />
          <div className="space-y-3">
            <h4 className="font-medium text-sm text-primary">Contribuinte</h4>

            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground">Tipo de Contribuinte</Label>
              <Select
                value={temp.tipoContribuinte || 'todos'}
                onValueChange={(val) => setTemp({ ...temp, tipoContribuinte: val })}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Selecione o filtro..." />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="todos">
                    Todos os Ativos (Principal, Espólio, Compromissário)
                  </SelectItem>
                  <SelectItem value="principal">Apenas Contribuinte Principal</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <Input
              placeholder="Nome"
              value={temp.nome}
              onChange={(e) => setTemp({ ...temp, nome: e.target.value })}
            />
            <Input
              placeholder="CPF/CNPJ"
              value={temp.cgccpf}
              onChange={(e) => setTemp({ ...temp, cgccpf: e.target.value })}
            />
          </div>
          <Separator />
          <div className="space-y-2">
            <h4 className="font-medium text-sm text-primary">Tributo & Débito</h4>
            <Input
              placeholder="Tributo (ex: IPTU)"
              value={temp.tributo}
              onChange={(e) => setTemp({ ...temp, tributo: e.target.value })}
            />
            <Input
              placeholder="Exercício (Ano exato)"
              type="number"
              value={temp.exercicio}
              onChange={(e) => setTemp({ ...temp, exercicio: e.target.value })}
            />
            <div className="flex gap-2">
              <Input
                placeholder="Valor Mín"
                type="number"
                value={temp.vlrMin}
                onChange={(e) => setTemp({ ...temp, vlrMin: e.target.value })}
              />
              <Input
                placeholder="Valor Máx"
                type="number"
                value={temp.vlrMax}
                onChange={(e) => setTemp({ ...temp, vlrMax: e.target.value })}
              />
            </div>
          </div>
        </div>
        <SheetFooter>
          <Button variant="outline" onClick={clear}>
            Limpar
          </Button>
          <Button onClick={apply}>Aplicar Filtros</Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
