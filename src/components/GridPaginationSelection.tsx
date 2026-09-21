import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  CheckSquare,
  Square,
  MinusSquare,
} from 'lucide-react'

export interface GridPaginationSelectionProps {
  // Selection state & stats
  selectedCount?: number
  totalCount: number
  currentPageCount?: number // Items on current page

  // Selection actions
  onSelectAll?: () => void
  onSelectPage?: () => void
  onDeselectAll?: () => void
  onDeselectPage?: () => void
  isPageFullySelected?: boolean
  isAllSelected?: boolean

  // Pagination state
  currentPage: number
  totalPages: number
  pageSize: number
  onPageChange: (page: number) => void
  onPageSizeChange: (size: number) => void
  pageSizeOptions?: number[]

  // Optional styling & labels
  itemName?: string // e.g. "registros", "débitos", "contribuintes", "carteiras"
  className?: string
  showSelectionButtons?: boolean
  disabled?: boolean
}

export function GridPaginationSelection({
  selectedCount = 0,
  totalCount,
  currentPageCount = 0,
  onSelectAll,
  onSelectPage,
  onDeselectAll,
  onDeselectPage,
  isPageFullySelected = false,
  isAllSelected = false,
  currentPage,
  totalPages,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = [10, 20, 50, 100],
  itemName = 'registros',
  className = '',
  showSelectionButtons = true,
  disabled = false,
}: GridPaginationSelectionProps) {
  const [jumpPageInput, setJumpPageInput] = useState('')

  const handleJumpPage = (e: React.FormEvent) => {
    e.preventDefault()
    const target = parseInt(jumpPageInput, 10)
    if (!isNaN(target) && target >= 1 && target <= totalPages) {
      onPageChange(target)
      setJumpPageInput('')
    }
  }

  const effectiveTotalPages = Math.max(1, totalPages)
  const canGoPrevious = currentPage > 1 && !disabled
  const canGoNext = currentPage < effectiveTotalPages && !disabled

  return (
    <div
      className={`flex flex-col md:flex-row items-center justify-between gap-4 py-3 px-4 bg-slate-50/90 dark:bg-slate-900/60 border rounded-lg text-sm ${className}`}
    >
      {/* Selection controls and count */}
      <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
        {showSelectionButtons && (
          <div className="flex items-center gap-1.5 flex-wrap">
            {onSelectAll && (
              <Button
                variant="outline"
                size="sm"
                onClick={onSelectAll}
                disabled={
                  disabled || totalCount === 0 || (isAllSelected && selectedCount === totalCount)
                }
                className="h-8 text-xs gap-1.5"
                title="Selecionar todos os registros de todas as páginas"
              >
                <CheckSquare className="h-3.5 w-3.5 text-primary" />
                <span className="hidden sm:inline">Selecionar</span> todos
              </Button>
            )}

            {onSelectPage && (
              <Button
                variant="outline"
                size="sm"
                onClick={onSelectPage}
                disabled={disabled || currentPageCount === 0 || isPageFullySelected}
                className="h-8 text-xs gap-1.5"
                title="Selecionar todos os registros visíveis nesta página"
              >
                <CheckSquare className="h-3.5 w-3.5 text-emerald-600" />
                <span className="hidden sm:inline">Selecionar</span> página
              </Button>
            )}

            {onDeselectPage && (
              <Button
                variant="outline"
                size="sm"
                onClick={onDeselectPage}
                disabled={disabled || selectedCount === 0}
                className="h-8 text-xs gap-1.5"
                title="Desmarcar registros visíveis nesta página"
              >
                <MinusSquare className="h-3.5 w-3.5 text-amber-600" />
                <span className="hidden sm:inline">Desmarcar</span> página
              </Button>
            )}

            {onDeselectAll && (
              <Button
                variant="outline"
                size="sm"
                onClick={onDeselectAll}
                disabled={disabled || selectedCount === 0}
                className="h-8 text-xs gap-1.5"
                title="Desmarcar todos os registros"
              >
                <Square className="h-3.5 w-3.5 text-slate-500" />
                <span className="hidden sm:inline">Desmarcar</span> todos
              </Button>
            )}
          </div>
        )}

        <div className="text-xs text-muted-foreground ml-1">
          {selectedCount > 0 ? (
            <span>
              <strong className="text-foreground font-semibold">
                {selectedCount.toLocaleString('pt-BR')}
              </strong>{' '}
              de <strong className="text-foreground">{totalCount.toLocaleString('pt-BR')}</strong>{' '}
              {itemName} selecionado(s)
            </span>
          ) : (
            <span>
              Total de{' '}
              <strong className="text-foreground">{totalCount.toLocaleString('pt-BR')}</strong>{' '}
              {itemName}
            </span>
          )}
        </div>
      </div>

      {/* Pagination & page size controls */}
      <div className="flex flex-wrap items-center gap-3 w-full md:w-auto justify-end">
        {/* Page size selector */}
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="whitespace-nowrap">Itens por página:</span>
          <Select
            value={String(pageSize)}
            onValueChange={(val) => onPageSizeChange(Number(val))}
            disabled={disabled}
          >
            <SelectTrigger className="h-8 w-[72px] text-xs">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map((opt) => (
                <SelectItem key={opt} value={String(opt)} className="text-xs">
                  {opt}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        {/* Page status */}
        <span className="text-xs text-muted-foreground whitespace-nowrap">
          Página{' '}
          <strong className="text-foreground">{Math.min(currentPage, effectiveTotalPages)}</strong>{' '}
          de <strong className="text-foreground">{effectiveTotalPages}</strong>
        </span>

        {/* Jump to page form */}
        <form onSubmit={handleJumpPage} className="flex items-center gap-1">
          <span className="text-xs text-muted-foreground whitespace-nowrap hidden lg:inline">
            Ir para:
          </span>
          <Input
            type="number"
            min={1}
            max={effectiveTotalPages}
            placeholder="#"
            value={jumpPageInput}
            onChange={(e) => setJumpPageInput(e.target.value)}
            disabled={disabled || effectiveTotalPages <= 1}
            className="h-8 w-14 text-xs px-2 text-center"
            title={`Digite um número de 1 a ${effectiveTotalPages} e aperte Enter`}
          />
          <Button
            type="submit"
            variant="outline"
            size="sm"
            disabled={disabled || !jumpPageInput || effectiveTotalPages <= 1}
            className="h-8 px-2 text-xs"
          >
            Ir
          </Button>
        </form>

        {/* Navigation buttons */}
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            onClick={() => onPageChange(1)}
            disabled={!canGoPrevious}
            className="h-8 w-8"
            title="Primeira página"
          >
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={!canGoPrevious}
            className="h-8 w-8"
            title="Página anterior"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={!canGoNext}
            className="h-8 w-8"
            title="Próxima página"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button
            variant="outline"
            size="icon"
            onClick={() => onPageChange(effectiveTotalPages)}
            disabled={!canGoNext}
            className="h-8 w-8"
            title="Última página"
          >
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  )
}
