import { useEffect, useMemo } from 'react'
import { Label } from '@/components/ui/label'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { DATABASE_SCHEMA, type VariableMapping } from '@/lib/template-schema'
import { AlertCircle, CheckCircle2 } from 'lucide-react'

interface VariableMappingEditorProps {
  variables: string[]
  mapping: VariableMapping
  onMappingChange: (mapping: VariableMapping) => void
}

export function VariableMappingEditor({
  variables,
  mapping,
  onMappingChange,
}: VariableMappingEditorProps) {
  const columnsForTable = useMemo(() => {
    const map: Record<string, { name: string; label: string }[]> = {}
    for (const table of DATABASE_SCHEMA) {
      map[table.name] = table.columns
    }
    return map
  }, [])

  const handleTableChange = (variable: string, table: string) => {
    const newMapping = { ...mapping }
    newMapping[variable] = { table, column: '' }
    onMappingChange(newMapping)
  }

  const handleColumnChange = (variable: string, column: string) => {
    const existing = mapping[variable]
    if (!existing) return
    const newMapping = { ...mapping }
    newMapping[variable] = { table: existing.table, column }
    onMappingChange(newMapping)
  }

  const cleanMapping = useMemo(() => {
    const cleaned: VariableMapping = {}
    for (const v of variables) {
      if (mapping[v]) cleaned[v] = mapping[v]
    }
    return cleaned
  }, [variables, mapping])

  useEffect(() => {
    const current = JSON.stringify(mapping)
    const cleaned = JSON.stringify(cleanMapping)
    if (current !== cleaned) {
      onMappingChange(cleanMapping)
    }
  }, [cleanMapping, mapping, onMappingChange])

  if (variables.length === 0) {
    return (
      <div className="rounded-lg border border-dashed border-border p-4 text-center text-sm text-muted-foreground">
        Nenhuma variável detectada no texto. Use o formato{' '}
        <code className="bg-muted px-1 rounded">{`{{nome_variavel}}`}</code> para criar variáveis.
      </div>
    )
  }

  return (
    <div className="space-y-3">
      <div className="flex items-center gap-2">
        <Label className="text-sm font-semibold">Mapeamento de Variáveis</Label>
        <Badge variant="secondary" className="text-xs">
          {variables.length} variável{variables.length > 1 ? 'is' : ''}
        </Badge>
      </div>
      <div className="space-y-2">
        {variables.map((variable) => {
          const varMapping = mapping[variable]
          const isMapped = varMapping && varMapping.table && varMapping.column
          return (
            <div
              key={variable}
              className="flex flex-col sm:flex-row sm:items-center gap-2 p-3 rounded-lg border border-border bg-slate-50/50"
            >
              <div className="flex items-center gap-2 sm:w-64 shrink-0">
                {isMapped ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                ) : (
                  <AlertCircle className="w-4 h-4 text-amber-500 shrink-0" />
                )}
                <code className="text-xs font-mono bg-white border border-border px-2 py-1 rounded">
                  {`{{${variable}}}`}
                </code>
                {!isMapped && (
                  <Badge
                    variant="outline"
                    className="text-[10px] text-amber-700 border-amber-300 bg-amber-50"
                  >
                    Pendente
                  </Badge>
                )}
              </div>
              <div className="flex flex-1 gap-2">
                <Select
                  value={varMapping?.table || ''}
                  onValueChange={(v) => handleTableChange(variable, v)}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Tabela de origem" />
                  </SelectTrigger>
                  <SelectContent>
                    {DATABASE_SCHEMA.map((t) => (
                      <SelectItem key={t.name} value={t.name}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select
                  value={varMapping?.column || ''}
                  onValueChange={(v) => handleColumnChange(variable, v)}
                  disabled={!varMapping?.table}
                >
                  <SelectTrigger className="flex-1">
                    <SelectValue placeholder="Coluna" />
                  </SelectTrigger>
                  <SelectContent>
                    {varMapping?.table &&
                      columnsForTable[varMapping.table]?.map((c) => (
                        <SelectItem key={c.name} value={c.name}>
                          {c.label}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}
