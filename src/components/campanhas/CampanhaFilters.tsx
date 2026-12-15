import { useEffect, useState } from 'react'
import { Filter, X } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { CampanhaFilterState } from '@/services/campanhas'

interface CampanhaFiltersProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  currentFilters: CampanhaFilterState
  onApply: (filters: CampanhaFilterState) => void
}

const EMPTY_FILTERS: CampanhaFilterState = {
  search: '',
  cpf: '',
  contactFilter: 'todos',
  phoneFilter: 'todos',
  emailFilter: 'todos',
  crcs: undefined,
}

export function CampanhaFilters({
  open,
  onOpenChange,
  currentFilters,
  onApply,
}: CampanhaFiltersProps) {
  const [draft, setDraft] = useState<CampanhaFilterState>(currentFilters)

  useEffect(() => {
    if (open) {
      setDraft({
        ...EMPTY_FILTERS,
        ...currentFilters,
      })
    }
  }, [open, currentFilters])

  const update = (patch: Partial<CampanhaFilterState>) =>
    setDraft((prev) => ({ ...prev, ...patch }))

  const handleApply = () => {
    onApply({
      ...draft,
      search: draft.search ?? '',
      cpf: draft.cpf ?? '',
    })
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[520px]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Filter className="h-4 w-4 text-primary" />
            Filtros Avançados
          </DialogTitle>
          <DialogDescription>
            Combine os filtros de contato de forma independente — por exemplo, contribuintes com
            telefone e sem e-mail.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-2">
          <div className="grid gap-1.5">
            <Label htmlFor="filtro-avancado-nome">Nome do contribuinte</Label>
            <Input
              id="filtro-avancado-nome"
              value={draft.search}
              onChange={(e) => update({ search: e.target.value })}
              placeholder="Ex.: João da Silva"
              autoComplete="off"
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="filtro-avancado-cpf">CPF / CNPJ</Label>
            <Input
              id="filtro-avancado-cpf"
              value={draft.cpf}
              onChange={(e) => update({ cpf: e.target.value })}
              placeholder="Somente números"
              inputMode="numeric"
              autoComplete="off"
            />
          </div>

          {/* Filtro independente de TELEFONE */}
          <div className="grid gap-1.5">
            <Label htmlFor="filtro-telefone">Telefone</Label>
            <Select
              value={draft.phoneFilter || 'todos'}
              onValueChange={(v) => update({ phoneFilter: v as 'todos' | 'com' | 'sem' })}
            >
              <SelectTrigger id="filtro-telefone" className="w-full">
                <SelectValue placeholder="Filtro de telefone" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Telefone: todos</SelectItem>
                <SelectItem value="com">Com telefone</SelectItem>
                <SelectItem value="sem">Sem telefone</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Filtro independente de E-MAIL */}
          <div className="grid gap-1.5">
            <Label htmlFor="filtro-email">E-mail</Label>
            <Select
              value={draft.emailFilter || 'todos'}
              onValueChange={(v) => update({ emailFilter: v as 'todos' | 'com' | 'sem' })}
            >
              <SelectTrigger id="filtro-email" className="w-full">
                <SelectValue placeholder="Filtro de e-mail" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">E-mail: todos</SelectItem>
                <SelectItem value="com">Com e-mail</SelectItem>
                <SelectItem value="sem">Sem e-mail</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="ghost"
            className="gap-1 text-muted-foreground"
            onClick={() => setDraft({ ...EMPTY_FILTERS })}
          >
            <X className="h-4 w-4" />
            Limpar
          </Button>
          <Button type="button" onClick={handleApply}>
            Aplicar filtros
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
