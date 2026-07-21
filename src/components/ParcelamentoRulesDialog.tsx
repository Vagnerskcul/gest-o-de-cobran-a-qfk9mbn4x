import { useState, useEffect } from 'react'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { supabase } from '@/lib/supabase/client'
import { Loader2, Save } from 'lucide-react'
import { toast } from 'sonner'
import { fetchParcelamentoRules, saveParcelamentoRules } from '@/services/parcelamentos'

interface ParcelamentoRulesDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
}

interface TriggerConfig {
  enabled: boolean
  days?: number
  channels: string[]
  templates: Record<string, string>
}

const DEFAULT_CONFIG = {
  pre_due: { enabled: true, days: 3, channels: ['WhatsApp'], templates: {} },
  due_date: { enabled: true, channels: ['WhatsApp'], templates: {} },
  post_due: { enabled: true, days: 3, channels: ['Email'], templates: {} },
}

export function ParcelamentoRulesDialog({ open, onOpenChange }: ParcelamentoRulesDialogProps) {
  const [loading, setLoading] = useState(false)
  const [saving, setSaving] = useState(false)
  const [config, setConfig] = useState<any>(DEFAULT_CONFIG)
  const [templates, setTemplates] = useState<Record<string, any[]>>({
    WhatsApp: [],
    Email: [],
    SMS: [],
  })

  useEffect(() => {
    if (open) {
      loadData()
    }
  }, [open])

  const loadData = async () => {
    setLoading(true)
    try {
      const [rules, waRes, emailRes, smsRes] = await Promise.all([
        fetchParcelamentoRules(),
        supabase.from('whatsapp_templates').select('id, nome_meta'),
        supabase.from('email_templates').select('id, nome'),
        supabase.from('sms_templates').select('id, nome'),
      ])
      setTemplates({
        WhatsApp: waRes.data || [],
        Email: emailRes.data || [],
        SMS: smsRes.data || [],
      })
      if (rules?.configuracao) {
        setConfig(rules.configuracao)
      }
    } catch {
      toast.error('Erro ao carregar configurações.')
    } finally {
      setLoading(false)
    }
  }

  const handleSave = async () => {
    setSaving(true)
    try {
      await saveParcelamentoRules(config)
      toast.success('Regras automáticas salvas com sucesso!')
      onOpenChange(false)
    } catch (err: any) {
      toast.error('Erro ao salvar regras', { description: err.message })
    } finally {
      setSaving(false)
    }
  }

  const updateTrigger = (key: string, field: string, value: any) => {
    setConfig((prev: any) => ({
      ...prev,
      [key]: { ...prev[key], [field]: value },
    }))
  }

  const toggleChannel = (triggerKey: string, channel: string) => {
    const current = config[triggerKey]?.channels || []
    const newList = current.includes(channel)
      ? current.filter((c: string) => c !== channel)
      : [...current, channel]
    updateTrigger(triggerKey, 'channels', newList)
  }

  const renderTrigger = (
    title: string,
    description: string,
    triggerKey: string,
    showDays: boolean,
    daysLabel: string,
  ) => {
    const trigger: TriggerConfig = config[triggerKey] || {
      enabled: false,
      channels: [],
      templates: {},
    }
    const availableChannels =
      triggerKey === 'post_due' ? ['Email', 'WhatsApp'] : ['WhatsApp', 'SMS']

    return (
      <div className="border border-border rounded-lg p-4 space-y-3 bg-slate-50">
        <div className="flex items-center justify-between">
          <div>
            <Label className="font-semibold text-slate-800">{title}</Label>
            <p className="text-xs text-muted-foreground mt-0.5">{description}</p>
          </div>
          <Switch
            checked={trigger.enabled}
            onCheckedChange={(c) => updateTrigger(triggerKey, 'enabled', c)}
          />
        </div>

        {trigger.enabled && (
          <>
            {showDays && (
              <div className="flex items-center gap-2">
                <Label className="text-xs whitespace-nowrap">{daysLabel}</Label>
                <Select
                  value={String(trigger.days || 3)}
                  onValueChange={(v) => updateTrigger(triggerKey, 'days', Number(v))}
                >
                  <SelectTrigger className="w-[100px] h-8">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3">3 dias</SelectItem>
                    <SelectItem value="5">5 dias</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-2">
              <Label className="text-xs font-semibold">Canais</Label>
              <div className="flex gap-2">
                {availableChannels.map((ch) => (
                  <Button
                    key={ch}
                    variant={trigger.channels?.includes(ch) ? 'default' : 'outline'}
                    size="sm"
                    className="h-7 text-xs"
                    onClick={() => toggleChannel(triggerKey, ch)}
                  >
                    {ch}
                  </Button>
                ))}
              </div>
            </div>

            {trigger.channels?.map((ch: string) => (
              <div key={ch} className="space-y-1">
                <Label className="text-xs">Template {ch}</Label>
                <Select
                  value={trigger.templates?.[ch] || ''}
                  onValueChange={(v) =>
                    updateTrigger(triggerKey, 'templates', {
                      ...(trigger.templates || {}),
                      [ch]: v,
                    })
                  }
                >
                  <SelectTrigger className="h-8">
                    <SelectValue placeholder={`Selecione template ${ch}...`} />
                  </SelectTrigger>
                  <SelectContent>
                    {templates[ch]?.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.nome_meta || t.nome}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            ))}
          </>
        )}
      </div>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[550px] max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Régua Automática de Parcelamentos</DialogTitle>
          <DialogDescription>
            Configure disparos automáticos baseados no vencimento das parcelas.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="flex justify-center p-8">
            <Loader2 className="w-6 h-6 animate-spin text-primary" />
          </div>
        ) : (
          <div className="py-4 space-y-4">
            {renderTrigger(
              'Lembrete Pré-Vencimento',
              'Enviado antes da data de vencimento da parcela.',
              'pre_due',
              true,
              'Dias antes do vencimento:',
            )}
            {renderTrigger(
              'Alerta de Vencimento',
              'Enviado no dia do vencimento da parcela.',
              'due_date',
              false,
              '',
            )}
            {renderTrigger(
              'Cobrança Pós-Vencimento',
              'Enviado após o vencimento se a parcela não foi paga.',
              'post_due',
              true,
              'Dias após o vencimento:',
            )}
          </div>
        )}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancelar
          </Button>
          <Button onClick={handleSave} disabled={saving || loading}>
            {saving ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : (
              <Save className="w-4 h-4 mr-2" />
            )}
            Salvar Regras
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
