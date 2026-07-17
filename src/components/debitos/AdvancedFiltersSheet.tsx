import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useState, useEffect } from 'react'
import { ScrollArea } from '@/components/ui/scroll-area'

export interface FiltersState {
  inscricao?: string
  endereco?: string
  cep?: string
  bairro?: string
  loteamento?: string
  matricula?: string
  quadra?: string
  lotes?: string
  tipoContribuinte?: string
  nome?: string
  cgccpf?: string
  crc?: number
  tributo?: string
  exercicio?: string
  exercicioMode?: 'exato' | 'faixa'
  exercicioMin?: string
  exercicioMax?: string
  idFisicoMode?: 'exato' | 'faixa'
  idFisico?: string
  idFisicoMin?: string
  idFisicoMax?: string
  vlrMin?: string
  vlrMax?: string
}

interface AdvancedFiltersSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onApplyFilters: (filters: FiltersState) => void
  currentFilters: FiltersState
}

export function AdvancedFiltersSheet({
  open,
  onOpenChange,
  onApplyFilters,
  currentFilters,
}: AdvancedFiltersSheetProps) {
  const [filters, setFilters] = useState<FiltersState>(currentFilters)

  useEffect(() => {
    setFilters(currentFilters)
  }, [currentFilters, open])

  const handleApply = () => {
    onApplyFilters(filters)
    onOpenChange(false)
  }

  const handleClear = () => {
    const empty: FiltersState = {
      tipoContribuinte: 'todos',
      exercicioMode: 'exato',
      idFisicoMode: 'exato',
    }
    setFilters(empty)
    onApplyFilters(empty)
    onOpenChange(false)
  }

  const handleInputChange = (field: keyof FiltersState, value: string) => {
    setFilters((prev) => ({ ...prev, [field]: value }))
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[400px] sm:w-[540px] flex flex-col p-0">
        <SheetHeader className="p-6 pb-2 border-b">
          <SheetTitle>Filtros Avançados</SheetTitle>
          <SheetDescription>Refine sua busca combinando múltiplos campos.</SheetDescription>
        </SheetHeader>

        <ScrollArea className="flex-1 px-6">
          <div className="space-y-6 pb-6 pt-6">
            {/* Físico (Imóvel) */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-primary">Físico (Imóvel)</h3>

              <div className="space-y-2">
                <Input
                  placeholder="Inscrição"
                  value={filters.inscricao || ''}
                  onChange={(e) => handleInputChange('inscricao', e.target.value)}
                  className="border-primary focus-visible:ring-primary"
                />
              </div>

              <div className="space-y-2">
                <Input
                  placeholder="Endereço"
                  value={filters.endereco || ''}
                  onChange={(e) => handleInputChange('endereco', e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  placeholder="CEP"
                  value={filters.cep || ''}
                  onChange={(e) => handleInputChange('cep', e.target.value)}
                />
                <Input
                  placeholder="Bairro"
                  value={filters.bairro || ''}
                  onChange={(e) => handleInputChange('bairro', e.target.value)}
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  placeholder="Loteamento"
                  value={filters.loteamento || ''}
                  onChange={(e) => handleInputChange('loteamento', e.target.value)}
                />
                <Input
                  placeholder="Matrícula"
                  value={filters.matricula || ''}
                  onChange={(e) => handleInputChange('matricula', e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">IdFisico</Label>
                <div className="flex items-center gap-2">
                  <ToggleGroup
                    type="single"
                    value={filters.idFisicoMode || 'exato'}
                    onValueChange={(val) => {
                      if (val) handleInputChange('idFisicoMode', val)
                    }}
                    className="rounded-md border"
                  >
                    <ToggleGroupItem value="exato" className="text-xs h-8 px-3">
                      Exato
                    </ToggleGroupItem>
                    <ToggleGroupItem value="faixa" className="text-xs h-8 px-3">
                      Faixa
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>
                {(filters.idFisicoMode || 'exato') === 'exato' ? (
                  <Input
                    placeholder="IdFisico"
                    type="number"
                    value={filters.idFisico || ''}
                    onChange={(e) => handleInputChange('idFisico', e.target.value)}
                  />
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      placeholder="De"
                      type="number"
                      value={filters.idFisicoMin || ''}
                      onChange={(e) => handleInputChange('idFisicoMin', e.target.value)}
                    />
                    <Input
                      placeholder="Até"
                      type="number"
                      value={filters.idFisicoMax || ''}
                      onChange={(e) => handleInputChange('idFisicoMax', e.target.value)}
                    />
                  </div>
                )}
              </div>
            </div>

            {/* Contribuinte */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-primary">Contribuinte</h3>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Tipo de Contribuinte</Label>
                <Select
                  value={filters.tipoContribuinte || 'todos'}
                  onValueChange={(val) => handleInputChange('tipoContribuinte', val)}
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Selecione..." />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="todos">Todos os Ativos (Principal, Espólio,...)</SelectItem>
                    <SelectItem value="principal">Apenas Principal</SelectItem>
                    <SelectItem value="ativos">Todos sem Data de Saída</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <Input
                  placeholder="Nome"
                  value={filters.nome || ''}
                  onChange={(e) => handleInputChange('nome', e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Input
                  placeholder="CPF/CNPJ"
                  value={filters.cgccpf || ''}
                  onChange={(e) => handleInputChange('cgccpf', e.target.value)}
                />
              </div>
            </div>

            {/* Tributo & Débito */}
            <div className="space-y-4">
              <h3 className="text-sm font-semibold text-primary">Tributo & Débito</h3>

              <div className="space-y-2">
                <Input
                  placeholder="Tributo (ex: IPTU)"
                  value={filters.tributo || ''}
                  onChange={(e) => handleInputChange('tributo', e.target.value)}
                />
              </div>

              <div className="space-y-2">
                <Label className="text-xs text-muted-foreground">Exercício (Ano)</Label>
                <div className="flex items-center gap-2">
                  <ToggleGroup
                    type="single"
                    value={filters.exercicioMode || 'exato'}
                    onValueChange={(val) => {
                      if (val) handleInputChange('exercicioMode', val)
                    }}
                    className="rounded-md border"
                  >
                    <ToggleGroupItem value="exato" className="text-xs h-8 px-3">
                      Exato
                    </ToggleGroupItem>
                    <ToggleGroupItem value="faixa" className="text-xs h-8 px-3">
                      Faixa
                    </ToggleGroupItem>
                  </ToggleGroup>
                </div>
                {(filters.exercicioMode || 'exato') === 'exato' ? (
                  <Input
                    placeholder="Ano"
                    type="number"
                    value={filters.exercicio || ''}
                    onChange={(e) => handleInputChange('exercicio', e.target.value)}
                  />
                ) : (
                  <div className="grid grid-cols-2 gap-4">
                    <Input
                      placeholder="De"
                      type="number"
                      value={filters.exercicioMin || ''}
                      onChange={(e) => handleInputChange('exercicioMin', e.target.value)}
                    />
                    <Input
                      placeholder="Até"
                      type="number"
                      value={filters.exercicioMax || ''}
                      onChange={(e) => handleInputChange('exercicioMax', e.target.value)}
                    />
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-4">
                <Input
                  placeholder="Valor Mín"
                  type="number"
                  value={filters.vlrMin || ''}
                  onChange={(e) => handleInputChange('vlrMin', e.target.value)}
                />
                <Input
                  placeholder="Valor Máx"
                  type="number"
                  value={filters.vlrMax || ''}
                  onChange={(e) => handleInputChange('vlrMax', e.target.value)}
                />
              </div>
            </div>
          </div>
        </ScrollArea>

        <div className="p-6 pt-4 border-t flex justify-end gap-3 bg-background">
          <Button variant="outline" onClick={handleClear}>
            Limpar
          </Button>
          <Button onClick={handleApply}>Aplicar Filtros</Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
