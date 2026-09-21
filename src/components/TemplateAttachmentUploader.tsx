import React, { useState, useRef } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import {
  UploadCloud,
  FileText,
  Trash2,
  Loader2,
  ExternalLink,
  CheckCircle2,
  File as FileIcon,
  Image as ImageIcon,
} from 'lucide-react'
import { toast } from 'sonner'

export interface AttachmentValue {
  url: string
  name?: string
  type?: string
}

interface TemplateAttachmentUploaderProps {
  value?: string
  attachmentName?: string
  attachmentType?: string
  onChange: (val: { url: string; name: string; type: string }) => void
  onRemove: () => void
  bucketName?: string
  disabled?: boolean
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5MB
const ALLOWED_MIME_TYPES = ['application/pdf', 'image/png', 'image/jpeg', 'image/jpg', 'image/webp']

export function TemplateAttachmentUploader({
  value = '',
  attachmentName = '',
  attachmentType = '',
  onChange,
  onRemove,
  bucketName = 'template-headers',
  disabled = false,
}: TemplateAttachmentUploaderProps) {
  const [isUploading, setIsUploading] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleUploadFile = async (file: File) => {
    if (!file) return

    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      toast.error('Formato inválido! Envie um PDF ou imagem (PNG, JPEG, WebP).')
      return
    }

    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error('Arquivo muito grande! O limite máximo é de 5MB.')
      return
    }

    setIsUploading(true)

    try {
      const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase()
      const uniquePath = `email-attachments/${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${cleanFileName}`

      const { data, error } = await supabase.storage.from(bucketName).upload(uniquePath, file, {
        cacheControl: '3600',
        upsert: true,
        contentType: file.type,
      })

      if (error) {
        throw error
      }

      const { data: publicUrlData } = supabase.storage
        .from(bucketName)
        .getPublicUrl(data?.path || uniquePath)

      const finalUrl = publicUrlData.publicUrl

      onChange({
        url: finalUrl,
        name: file.name,
        type:
          file.type ||
          (file.name.endsWith('.pdf') ? 'application/pdf' : 'application/octet-stream'),
      })

      toast.success('Arquivo anexado e armazenado com sucesso no Supabase!')
    } catch (err: any) {
      console.error('Attachment upload error:', err)
      toast.error('Erro ao enviar anexo', {
        description: err.message || 'Verifique as permissões de storage.',
      })
    } finally {
      setIsUploading(false)
      if (fileInputRef.current) {
        fileInputRef.current.value = ''
      }
    }
  }

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (file) {
      handleUploadFile(file)
    }
  }

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true)
    } else if (e.type === 'dragleave') {
      setDragActive(false)
    }
  }

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault()
    e.stopPropagation()
    setDragActive(false)
    if (disabled || isUploading) return

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleUploadFile(e.dataTransfer.files[0])
    }
  }

  const isPdf =
    attachmentType?.includes('pdf') ||
    attachmentName?.toLowerCase().endsWith('.pdf') ||
    value?.toLowerCase().endsWith('.pdf')

  const isImage =
    attachmentType?.startsWith('image/') ||
    /\.(png|jpe?g|webp)$/i.test(attachmentName || value || '')

  return (
    <div className="space-y-3">
      <input
        ref={fileInputRef}
        type="file"
        accept="application/pdf,image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileInputChange}
        disabled={disabled || isUploading}
      />

      {!value ? (
        <div
          onDragEnter={handleDrag}
          onDragLeave={handleDrag}
          onDragOver={handleDrag}
          onDrop={handleDrop}
          onClick={() => {
            if (!disabled && !isUploading) {
              fileInputRef.current?.click()
            }
          }}
          className={`border-2 border-dashed rounded-lg p-5 text-center cursor-pointer transition-all flex flex-col items-center justify-center gap-2 ${
            dragActive
              ? 'border-primary bg-primary/5 scale-[1.01]'
              : 'border-slate-300 hover:border-primary/60 bg-white'
          } ${disabled || isUploading ? 'opacity-60 cursor-not-allowed' : ''}`}
        >
          {isUploading ? (
            <div className="flex flex-col items-center gap-2 py-2">
              <Loader2 className="w-8 h-8 text-primary animate-spin" />
              <p className="text-xs font-semibold text-primary">
                Enviando anexo para o Supabase Storage...
              </p>
              <p className="text-[11px] text-muted-foreground">Isso pode levar alguns segundos.</p>
            </div>
          ) : (
            <>
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <UploadCloud className="w-5 h-5" />
              </div>
              <div className="space-y-0.5">
                <p className="text-xs font-semibold text-slate-800">
                  Clique para anexar arquivo ou arraste aqui
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Formatos aceitos: PDF ou imagem (PNG, JPG, WebP) até 5MB
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-1 h-7 text-xs bg-slate-50 pointer-events-none"
              >
                <FileIcon className="w-3.5 h-3.5 mr-1.5" />
                Selecionar Arquivo do Computador
              </Button>
            </>
          )}
        </div>
      ) : (
        <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-12 h-12 rounded-md border bg-slate-100 flex items-center justify-center overflow-hidden shrink-0">
                {isPdf ? (
                  <FileText className="w-6 h-6 text-red-600" />
                ) : isImage ? (
                  <img
                    src={value}
                    alt="Preview"
                    className="w-full h-full object-cover"
                    onError={(e) => {
                      ;(e.currentTarget as HTMLElement).style.display = 'none'
                    }}
                  />
                ) : (
                  <FileIcon className="w-6 h-6 text-primary" />
                )}
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-800 truncate max-w-[200px] sm:max-w-[280px]">
                    {attachmentName || 'Arquivo anexado'}
                  </span>
                  <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-medium flex items-center gap-1 shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> Supabase Storage
                  </span>
                </div>
                <div className="flex items-center gap-2 pt-0.5">
                  <span className="text-[11px] text-muted-foreground uppercase font-medium">
                    {isPdf ? 'Documento PDF' : isImage ? 'Imagem' : 'Arquivo'}
                  </span>
                  <span>•</span>
                  <a
                    href={value}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-primary hover:underline flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" /> Visualizar anexo
                  </a>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-8 text-xs"
                onClick={() => fileInputRef.current?.click()}
                disabled={disabled || isUploading}
                title="Substituir arquivo"
              >
                {isUploading ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <>
                    <UploadCloud className="w-3.5 h-3.5 mr-1" /> Substituir
                  </>
                )}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 text-destructive hover:bg-destructive/10 hover:text-destructive px-2"
                onClick={onRemove}
                disabled={disabled || isUploading}
                title="Remover anexo"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
