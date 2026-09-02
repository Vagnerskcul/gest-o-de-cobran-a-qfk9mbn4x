import { useState, useEffect } from 'react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@/components/ui/sheet'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { RotateCcw, FileText, X } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import type { CampanhaFilterState } from '@/services/campanhas'

interface CampanhaFiltersProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onApply: (filters: CampanhaFilterState) => void
  currentFilters: CampanhaFilterState
}

export function CampanhaFilters({
  open,
  onOpenChange,
  onApply,
  currentFilters,
}: CampanhaFiltersProps) {
  const [filters, setFilters] = useState<CampanhaFilterState>(currentFilters)

  useEffect(() => {
    setFilters(currentFilters)
  }, [currentFilters, open])

  const handleReset = () => {
    const resetState: CampanhaFilterState = {
      search: '',
      cpf: '',
      contactFilter: 'todos',
      crcs: undefined,
    }
    setFilters(resetState)
    onApply(resetState)
  }

  const handleSave = () => {
    onApply(filters)
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-full sm:max-w-md flex flex-col p-0">
        <SheetHeader className="p-6 pb-4 border-b">
          <SheetTitle>Filtros de Contribuintes</SheetTitle>
          <SheetDescription>
            Filtre os contribuintes para envio da campanha por dados e canais válidos.
          </SheetDescription>
        </SheetHeader>

        <div className="flex-1 p-6 space-y-5 overflow-auto">
          <div className="space-y-2">
            <Label htmlFor="search-input" className="text-sm font-semibold">
              Nome do Contribuinte
            </Label>
            <Input
              id="search-input"
              placeholder="Ex: João da Silva"
              value={filters.search}
              onChange={(e) => setFilters((prev) => ({ ...prev, search: e.target.value }))}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="cpf-input" className="text-sm font-semibold">
              CPF / CNPJ
            </Label>
            <Input
              id="cpf-input"
              placeholder="Digite apenas números ou formatado"
              value={filters.cpf}
              onChange={(e) => setFilters((prev) => ({ ...prev, cpf: e.target.value }))}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-sm font-semibold">Tipo de Contato Disponível</Label>
            <Select
              value={filters.contactFilter}
              onValueChange={(v) =>
                setFilters((prev) => ({
                  ...prev,
                  contactFilter: v as CampanhaFilterState['contactFilter'],
                }))
              }
            >
              <SelectTrigger>
                <SelectValue placeholder="Selecione..." />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos os contribuintes</SelectItem>
                <SelectItem value="com_telefone">Com telefone / celular cadastrado</SelectItem>
                <SelectItem value="com_email">Com e-mail cadastrado</SelectItem>
                <SelectItem value="com_ambos">Com telefone e e-mail cadastrados</SelectItem>
                <SelectItem value="sem_telefone">Sem telefone</SelectItem>
                <SelectItem value="sem_email">Sem e-mail</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">
              Para campanhas de WhatsApp, recomenda-se filtrar por quem tem telefone. Para campanhas
              de E-mail, por quem tem e-mail.
            </p>
          </div>

          {filters.crcs && filters.crcs.length > 0 && (
            <div className="p-3 bg-purple-50/70 border border-purple-200 rounded-lg space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-purple-900">
                  <FileText className="w-4 h-4 text-purple-600" />
                  <span>Filtro por Arquivo TXT Ativo</span>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-purple-700 hover:text-purple-900 hover:bg-purple-100 text-xs"
                  onClick={() => setFilters((prev) => ({ ...prev, crcs: undefined }))}
                >
                  <X className="w-3.5 h-3.5 mr-1" /> Remover
                </Button>
              </div>
              <p className="text-xs text-purple-800">
                O grid está restringido a <strong>{filters.crcs.length}</strong> CRCs carregados do
                arquivo TXT.
              </p>
            </div>
          )}
        </div>

        <SheetFooter className="p-6 pt-4 border-t flex flex-row items-center justify-between gap-3">
          <Button variant="ghost" size="sm" onClick={handleReset} className="text-muted-foreground">
            <RotateCcw className="w-4 h-4 mr-1.5" /> Limpar Filtros
          </Button>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button size="sm" onClick={handleSave}>
              Aplicar Filtros
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
