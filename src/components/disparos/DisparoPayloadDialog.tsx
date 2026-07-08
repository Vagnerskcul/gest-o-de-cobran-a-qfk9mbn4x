import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog'

interface DisparoPayloadDialogProps {
  payloadView: any
  onClose: () => void
}

export function DisparoPayloadDialog({ payloadView, onClose }: DisparoPayloadDialogProps) {
  return (
    <Dialog open={!!payloadView} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Mensagem Enviada</DialogTitle>
        </DialogHeader>
        <div className="bg-slate-50 p-4 rounded-md border border-border overflow-auto max-h-[500px]">
          <h4 className="text-sm font-semibold mb-2">Dados do Disparo</h4>
          <div className="grid grid-cols-2 gap-2 text-xs mb-4">
            <div>
              <span className="font-semibold">ID:</span> {payloadView?.id}
            </div>
            <div>
              <span className="font-semibold">Status:</span> {payloadView?.status}
            </div>
            <div>
              <span className="font-semibold">Destino:</span> {payloadView?.telefone_destino}
            </div>
            <div>
              <span className="font-semibold">Data:</span>{' '}
              {payloadView && new Date(payloadView.created_at).toLocaleString('pt-BR')}
            </div>
          </div>
          <h4 className="text-sm font-semibold mb-2 border-t pt-2 border-border">
            Payload / Conteúdo
          </h4>
          {payloadView?.payload_enviado ? (
            <pre className="text-xs font-mono whitespace-pre-wrap">
              {JSON.stringify(
                payloadView.payload_enviado.messaging_product
                  ? {
                      messaging_product: payloadView.payload_enviado.messaging_product,
                      recipient_type: payloadView.payload_enviado.recipient_type,
                      to: payloadView.payload_enviado.to,
                      type: payloadView.payload_enviado.type,
                      template: payloadView.payload_enviado.template?.name
                        ? {
                            name: payloadView.payload_enviado.template.name,
                            language: payloadView.payload_enviado.template.language,
                            components: Array.isArray(
                              payloadView.payload_enviado.template.components,
                            )
                              ? payloadView.payload_enviado.template.components.map((c: any) => ({
                                  type: c.type,
                                  parameters: Array.isArray(c.parameters)
                                    ? c.parameters.map((p: any) => ({
                                        type: p.type,
                                        parameter_name: p.parameter_name,
                                        text: p.text,
                                        ...p,
                                      }))
                                    : c.parameters,
                                  ...c,
                                }))
                              : payloadView.payload_enviado.template.components,
                            ...payloadView.payload_enviado.template,
                          }
                        : payloadView.payload_enviado.template,
                      ...payloadView.payload_enviado,
                    }
                  : payloadView.payload_enviado,
                null,
                2,
              )}
            </pre>
          ) : (
            <p className="text-xs text-muted-foreground italic">
              Nenhum payload registrado para este disparo.
            </p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  )
}
