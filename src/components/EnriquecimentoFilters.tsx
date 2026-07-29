import { useState, useEffect } from 'react'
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
import { ScrollArea } from '@/components/ui/scroll-area'
import { Checkbox } from '@/components/ui/checkbox'
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { ChevronDown } from 'lucide-react'
import type { EnriquecimentoFilterState } from '@/services/contribuintes'

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  onApply: (filters: EnriquecimentoFilterState) => void
  currentFilters: EnriquecimentoFilterState
  carteiras: { id: string; nome: string }[]
}

export function EnriquecimentoFilters({
  open,
  onOpenChange,
  onApply,
  currentFilters,
  carteiras,
}: Props) {
  const [local, setLocal] = useState<EnriquecimentoFilterState>(currentFilters)

  useEffect(() => {
    setLocal(currentFilters)
  }, [currentFilters, open])

  const handleApply = () => {
    onApply(local)
  }

  const handleClear = () => {
    const empty: EnriquecimentoFilterState = {
      search: '',
      cpf: '',
      carteiraIds: [],
      contactFilter: 'todos',
    }
    setLocal(empty)
    onApply(empty)
  }

  const toggleCarteira = (id: string) => {
    setLocal((prev) => ({
      ...prev,
      carteiraIds: prev.carteiraIds.includes(id)
        ? prev.carteiraIds.filter((c) => c !== id)
        : [...prev.carteiraIds, id],
    }))
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="w-[400px] sm:w-[480px] flex flex-col p-0">
        <SheetHeader className="p-6 pb-2 border-b">
          <SheetTitle>Filtros Avançados</SheetTitle>
          <SheetDescription>Refine a lista de contribuintes.</SheetDescription>
        </SheetHeader>
        <ScrollArea className="flex-1 px-6">
          <div className="space-y-6 pb-6 pt-6">
            <div className="space-y-2">
              <Label>Nome</Label>
              <Input
                placeholder="Buscar por nome..."
                value={local.search}
                onChange={(e) => setLocal((p) => ({ ...p, search: e.target.value }))}
              />
            </div>
            <div className="space-y-2">
              <Label>CPF/CNPJ</Label>
              <Input
                placeholder="Apenas dígitos"
                value={local.cpf}
                onChange={(e) =>
                  setLocal((p) => ({ ...p, cpf: e.target.value.replace(/\D/g, '') }))
                }
              />
            </div>
            <div className="space-y-2">
              <Label>Carteiras</Label>
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="w-full justify-between">
                    {local.carteiraIds.length === 0
                      ? 'Todas as carteiras'
                      : `${local.carteiraIds.length} selecionada(s)`}
                    <ChevronDown className="w-4 h-4" />
                  </Button>
                </PopoverTrigger>
                <PopoverContent className="w-[360px] p-0" align="start">
                  <ScrollArea className="h-[200px]">
                    <div className="p-2 space-y-1">
                      {carteiras.map((c) => (
                        <div
                          key={c.id}
                          className="flex items-center space-x-2 p-1.5 hover:bg-slate-50 rounded"
                        >
                          <Checkbox
                            id={`cart-${c.id}`}
                            checked={local.carteiraIds.includes(c.id)}
                            onCheckedChange={() => toggleCarteira(c.id)}
                          />
                          <Label htmlFor={`cart-${c.id}`} className="text-sm cursor-pointer flex-1">
                            {c.nome}
                          </Label>
                        </div>
                      ))}
                    </div>
                  </ScrollArea>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-2">
              <Label>Dados de Contato</Label>
              <RadioGroup
                value={local.contactFilter}
                onValueChange={(val) => setLocal((p) => ({ ...p, contactFilter: val }))}
              >
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="todos" id="rf-todos" />
                  <Label htmlFor="rf-todos" className="text-sm cursor-pointer">
                    Todos (incluindo com dados)
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="sem_telefone" id="rf-sem-tel" />
                  <Label htmlFor="rf-sem-tel" className="text-sm cursor-pointer">
                    Sem telefone
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="sem_email" id="rf-sem-email" />
                  <Label htmlFor="rf-sem-email" className="text-sm cursor-pointer">
                    Sem email
                  </Label>
                </div>
                <div className="flex items-center space-x-2">
                  <RadioGroupItem value="sem_email_telefone" id="rf-sem-ambos" />
                  <Label htmlFor="rf-sem-ambos" className="text-sm cursor-pointer">
                    Sem email e sem telefone
                  </Label>
                </div>
              </RadioGroup>
            </div>
          </div>
        </ScrollArea>
        <div className="p-6 pt-4 border-t flex justify-end gap-3 bg-background">
          <Button variant="outline" onClick={handleClear}>
            Limpar filtros
          </Button>
          <Button onClick={handleApply}>Aplicar</Button>
        </div>
      </SheetContent>
    </Sheet>
  )
}
