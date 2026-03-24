import { useState } from 'react'
import {
  ExternalLink,
  DollarSign,
  Plus,
  Search,
  SlidersHorizontal,
  ChevronLeft,
  ChevronRight,
  ChevronsRight,
  ChevronsLeft,
  ChevronDown,
} from 'lucide-react'
import { mockDebtors, Debtor } from '@/lib/mock'
import { DebtorCard } from '@/components/DebtorCard'
import { DebtorDetails } from '@/components/DebtorDetails'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Checkbox } from '@/components/ui/checkbox'
import { ScrollArea } from '@/components/ui/scroll-area'

export default function Index() {
  const [selectedDebtor, setSelectedDebtor] = useState<Debtor | null>(null)

  return (
    <div className="flex flex-col h-full bg-[#F9FAFB]">
      {/* Sub-header context */}
      <div className="bg-white border-b border-border p-4 shrink-0 shadow-sm z-10 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <h2 className="text-xl font-medium tracking-tight text-foreground">
            2025 Imobiliário (Valid I-O)
          </h2>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm text-muted-foreground hidden lg:inline">
            Acesse suas carteiras:
          </span>
          <Select defaultValue="2025">
            <SelectTrigger className="w-[240px] h-9 bg-white border-border">
              <SelectValue placeholder="Selecione..." />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="2025">2025 Imobiliário (Valid I-O)</SelectItem>
              <SelectItem value="2024">2024 Mobiliário</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {/* Toolbar */}
      <div className="bg-white border-b border-border p-3 shrink-0 flex items-center justify-between gap-4 overflow-x-auto">
        <div className="flex items-center gap-3 text-muted-foreground text-sm font-medium">
          <button className="flex items-center gap-2 px-2 py-1 hover:text-primary transition-colors cursor-not-allowed opacity-50">
            <PhoneIcon className="w-4 h-4" /> Iniciar discagem
          </button>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Button
            variant="outline"
            size="sm"
            className="text-primary border-primary/30 hover:bg-primary/5 h-8"
          >
            <ExternalLink className="w-4 h-4 mr-2" /> Agendamentos
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="text-primary border-primary/30 hover:bg-primary/5 h-8"
          >
            <ExternalLink className="w-4 h-4 mr-2" /> Promessas de pagamento
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8 rounded-full ml-2">
            <DollarSign className="w-4 h-4 text-muted-foreground" />
          </Button>
          <Button variant="outline" size="icon" className="h-8 w-8 rounded-full">
            <Plus className="w-4 h-4 text-muted-foreground" />
          </Button>
        </div>
      </div>

      {/* Search & Content Area */}
      <div className="flex-1 flex flex-col min-h-0">
        <div className="p-4 shrink-0 flex gap-2 max-w-5xl w-full mx-auto">
          <div className="relative flex-1">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por nome, CPF/CNPJ, telefone, e-mail..."
              className="pl-9 h-10 bg-white"
            />
          </div>
          <Button className="h-10 px-6 bg-primary hover:bg-primary/90 text-white">
            <Search className="w-4 h-4 mr-2" /> Buscar
          </Button>
          <Button variant="outline" className="h-10 bg-white">
            <SlidersHorizontal className="w-4 h-4 mr-2" /> Aplicar filtros
          </Button>
        </div>

        {/* List & Details container */}
        <div className="flex-1 flex overflow-hidden max-w-7xl mx-auto w-full px-4 pb-4">
          {/* Main List */}
          <div className="flex-1 flex flex-col min-w-0 bg-white border border-border rounded-lg shadow-sm overflow-hidden relative">
            {/* List Header */}
            <div className="p-3 border-b border-border flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-3">
                <Checkbox id="select-all" />
                <span className="text-sm text-muted-foreground">
                  1 - {mockDebtors.length} de 86 clientes encontrados.
                </span>
              </div>
              <div className="flex items-center gap-1 text-muted-foreground">
                <button className="p-1 hover:text-foreground">
                  <ChevronsLeft className="w-4 h-4" />
                </button>
                <button className="p-1 hover:text-foreground">
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button className="p-1 hover:text-foreground">
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button className="p-1 hover:text-foreground">
                  <ChevronsRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-2 flex justify-end gap-2 border-b border-border bg-slate-50/30">
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs bg-primary text-white border-transparent hover:bg-primary/90"
              >
                Data do vencimento: do menor para o maior <ChevronDown className="w-3 h-3 ml-1" />
              </Button>
              <Button
                variant="outline"
                size="sm"
                className="h-7 text-xs text-primary border-primary hover:bg-primary/5"
              >
                Tempo da dívida <ChevronDown className="w-3 h-3 ml-1" />
              </Button>
            </div>

            {/* List Content */}
            <ScrollArea className="flex-1 p-4 scrollbar-thin">
              <div className="flex flex-col gap-4 max-w-3xl">
                {mockDebtors.map((debtor) => (
                  <DebtorCard
                    key={debtor.id}
                    debtor={debtor}
                    isSelected={selectedDebtor?.id === debtor.id}
                    onClick={() => setSelectedDebtor(debtor)}
                  />
                ))}
              </div>
            </ScrollArea>
          </div>

          {/* Right Sliding Panel */}
          {selectedDebtor && (
            <div className="ml-4 h-full hidden lg:block animate-in slide-in-from-right-8 duration-300">
              <DebtorDetails debtor={selectedDebtor} onClose={() => setSelectedDebtor(null)} />
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

function PhoneIcon(props: any) {
  return (
    <svg
      {...props}
      xmlns="http://www.w3.org/2000/svg"
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
    </svg>
  )
}
