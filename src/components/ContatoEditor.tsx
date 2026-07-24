import { useState } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog'
import { Plus, Trash2, Loader2 } from 'lucide-react'
import {
  addContato,
  deleteContato,
  logHigienizacao,
  type ContribuinteWithContatos,
} from '@/services/contribuintes'
import { formatContactLabel } from '@/lib/parse-contacts'
import { useToast } from '@/hooks/use-toast'

interface ContatoEditorProps {
  contribuinte: ContribuinteWithContatos | null
  onClose: () => void
  onSaved: () => void
  logDeletions?: boolean
}

export function ContatoEditor({
  contribuinte,
  onClose,
  onSaved,
  logDeletions = false,
}: ContatoEditorProps) {
  const { toast } = useToast()
  const [newTipo, setNewTipo] = useState('telefone_celular')
  const [newValor, setNewValor] = useState('')
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<string | null>(null)

  if (!contribuinte) return null
  const contatos = contribuinte.contatos || []

  const handleAdd = async () => {
    if (!newValor.trim()) return
    setSaving(true)
    const { error } = await addContato(contribuinte.CRC, newTipo, newValor.trim())
    if (error) {
      toast({ title: 'Erro', description: 'Falha ao adicionar contato.', variant: 'destructive' })
    } else {
      toast({ title: 'Sucesso', description: 'Contato adicionado.' })
      setNewValor('')
      onSaved()
    }
    setSaving(false)
  }

  const handleDelete = async (id: string, valor: string, tipo: string) => {
    setDeletingId(id)
    const { error } = await deleteContato(id)
    if (error) {
      toast({ title: 'Erro', description: 'Falha ao remover contato.', variant: 'destructive' })
    } else {
      if (logDeletions) {
        const { data: userData } = await supabase.auth.getUser()
        await logHigienizacao(
          contribuinte.CRC,
          'contato_removido',
          {
            contato_id: id,
            contato_valor: valor,
            contato_tipo: tipo,
            reason: 'Marcado como inválido',
          },
          userData?.user?.id,
        )
      }
      toast({ title: 'Sucesso', description: 'Contato removido.' })
      onSaved()
    }
    setDeletingId(null)
  }

  return (
    <Dialog open={!!contribuinte} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="sm:max-w-[500px]">
        <DialogHeader>
          <DialogTitle>Contatos — {contribuinte.Nome || 'Sem nome'}</DialogTitle>
          <DialogDescription>
            CRC: {contribuinte.CRC} • CPF/CNPJ: {contribuinte.CgcCpf || 'N/I'}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-2 max-h-[300px] overflow-y-auto">
          {contatos.length === 0 ? (
            <p className="text-sm text-muted-foreground italic py-4 text-center">
              Nenhum contato cadastrado.
            </p>
          ) : (
            contatos.map((ct) => (
              <div
                key={ct.id}
                className="flex items-center gap-2 p-2 rounded-md bg-slate-50 border"
              >
                <Badge variant="outline" className="text-[10px] whitespace-nowrap">
                  {formatContactLabel(ct.tipo)}
                </Badge>
                <span className="text-sm flex-1 truncate">{ct.valor}</span>
                {ct.principal && (
                  <Badge variant="default" className="text-[10px]">
                    Principal
                  </Badge>
                )}
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7"
                  onClick={() => handleDelete(ct.id, ct.valor, ct.tipo)}
                  disabled={deletingId === ct.id}
                >
                  {deletingId === ct.id ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="w-3.5 h-3.5 text-destructive" />
                  )}
                </Button>
              </div>
            ))
          )}
        </div>

        <div className="flex items-center gap-2 pt-2 border-t">
          <Input
            value={newValor}
            onChange={(e) => setNewValor(e.target.value)}
            placeholder={newTipo === 'email' ? 'email@exemplo.com' : '(00) 00000-0000'}
            className="flex-1"
            onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
          />
          <Select value={newTipo} onValueChange={setNewTipo}>
            <SelectTrigger className="w-[140px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="telefone_celular">Celular</SelectItem>
              <SelectItem value="telefone_fixo">Fixo</SelectItem>
              <SelectItem value="email">E-mail</SelectItem>
              <SelectItem value="outro">Outro</SelectItem>
            </SelectContent>
          </Select>
          <Button size="icon" onClick={handleAdd} disabled={saving || !newValor.trim()}>
            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
          </Button>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            Fechar
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
