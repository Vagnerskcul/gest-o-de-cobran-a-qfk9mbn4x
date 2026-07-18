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
            Payload da API Meta
          </h4>
          {payloadView?.payload_enviado ? (
            <div className="bg-slate-900 text-green-400 p-4 rounded-md overflow-x-auto">
              <pre className="text-xs font-mono whitespace-pre-wrap">
                {JSON.stringify(payloadView.payload_enviado, null, 2)}
              </pre>
            </div>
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
