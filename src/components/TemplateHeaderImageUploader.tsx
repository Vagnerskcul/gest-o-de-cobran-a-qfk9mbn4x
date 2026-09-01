import React, { useState, useRef } from 'react'
import { supabase } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  UploadCloud,
  Image as ImageIcon,
  Trash2,
  Loader2,
  ExternalLink,
  Link2,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react'
import { toast } from 'sonner'

interface TemplateHeaderImageUploaderProps {
  value: string
  onChange: (url: string) => void
  bucketName?: string
  disabled?: boolean
}

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024 // 5MB
const ALLOWED_MIME_TYPES = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp']

export function TemplateHeaderImageUploader({
  value,
  onChange,
  bucketName = 'template-headers',
  disabled = false,
}: TemplateHeaderImageUploaderProps) {
  const [isUploading, setIsUploading] = useState(false)
  const [showManualUrl, setShowManualUrl] = useState(false)
  const [dragActive, setDragActive] = useState(false)
  const [imageError, setImageError] = useState(false)
  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const handleUploadFile = async (file: File) => {
    if (!file) return

    // Validate mime type
    if (!ALLOWED_MIME_TYPES.includes(file.type)) {
      toast.error('Formato inválido! Envie uma imagem PNG, JPEG ou WebP.')
      return
    }

    // Validate size
    if (file.size > MAX_FILE_SIZE_BYTES) {
      toast.error('Arquivo muito grande! O tamanho máximo permitido é de 5MB.')
      return
    }

    setIsUploading(true)
    setImageError(false)

    try {
      const fileExt = file.name.split('.').pop() || 'png'
      const cleanFileName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').toLowerCase()
      const uniquePath = `headers/${Date.now()}_${Math.random().toString(36).substring(2, 7)}_${cleanFileName}`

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
      onChange(finalUrl)
      toast.success('Imagem enviada e armazenada no Supabase com sucesso!')
    } catch (err: any) {
      console.error('Storage upload error:', err)
      toast.error('Erro ao fazer upload da imagem', {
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

  const handleRemoveImage = () => {
    onChange('')
    setImageError(false)
  }

  const isSupabaseStorageUrl = value?.includes('/storage/v1/object/public/')

  return (
    <div className="space-y-3">
      {/* Hidden File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={handleFileInputChange}
        disabled={disabled || isUploading}
      />

      {/* When NO image is chosen yet */}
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
                Enviando imagem para o Supabase Storage...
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
                  Clique para selecionar ou arraste uma imagem aqui
                </p>
                <p className="text-[11px] text-muted-foreground">
                  Formatos aceitos: PNG, JPG ou WebP (máximo 5MB)
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-1 h-7 text-xs bg-slate-50 pointer-events-none"
              >
                <ImageIcon className="w-3.5 h-3.5 mr-1.5" />
                Fazer Upload do Computador
              </Button>
            </>
          )}
        </div>
      ) : (
        /* Image Preview Card */
        <div className="p-3 bg-white border border-slate-200 rounded-lg shadow-sm space-y-3">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative w-20 h-20 rounded-md border bg-slate-100 flex items-center justify-center overflow-hidden shrink-0">
                {!imageError ? (
                  <img
                    src={value}
                    alt="Header Preview"
                    className="w-full h-full object-cover"
                    onError={() => setImageError(true)}
                  />
                ) : (
                  <div className="flex flex-col items-center justify-center p-1 text-center text-amber-600">
                    <AlertCircle className="w-5 h-5" />
                    <span className="text-[9px] mt-0.5 leading-tight">Falha ao carregar</span>
                  </div>
                )}
              </div>
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-bold text-slate-800">Imagem do Cabeçalho</span>
                  {isSupabaseStorageUrl ? (
                    <span className="text-[10px] bg-emerald-100 text-emerald-800 px-1.5 py-0.5 rounded font-medium flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Supabase Storage
                    </span>
                  ) : (
                    <span className="text-[10px] bg-slate-100 text-slate-700 px-1.5 py-0.5 rounded font-medium">
                      URL Externa
                    </span>
                  )}
                </div>
                <p
                  className="text-[11px] text-muted-foreground truncate max-w-[280px] sm:max-w-[340px]"
                  title={value}
                >
                  {value}
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <a
                    href={value}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-[11px] text-primary hover:underline flex items-center gap-1"
                  >
                    <ExternalLink className="w-3 h-3" /> Abrir link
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
                title="Substituir imagem"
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
                onClick={handleRemoveImage}
                disabled={disabled || isUploading}
                title="Remover imagem"
              >
                <Trash2 className="w-4 h-4" />
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Optional fallback/toggle to enter or edit URL manually */}
      <div className="pt-1">
        <button
          type="button"
          onClick={() => setShowManualUrl(!showManualUrl)}
          className="text-[11px] font-medium text-slate-500 hover:text-slate-800 flex items-center gap-1 cursor-pointer"
        >
          <Link2 className="w-3 h-3" />
          {showManualUrl
            ? 'Ocultar campo de URL manual'
            : 'Prefere colar uma URL pública manualmente?'}
        </button>

        {showManualUrl && (
          <div className="mt-2 space-y-1 p-2.5 bg-slate-100/70 border rounded-md">
            <Label className="text-[11px] font-semibold text-slate-700">
              URL Pública da Imagem (HTTPS)
            </Label>
            <Input
              className="h-8 text-xs bg-white"
              placeholder="https://.../imagem.png"
              value={value}
              onChange={(e) => {
                onChange(e.target.value)
                setImageError(false)
              }}
              disabled={disabled || isUploading}
            />
            <p className="text-[10px] text-muted-foreground">
              A URL deve ser pública e direta para um arquivo de imagem (PNG ou JPG) para ser aceita
              pela Meta.
            </p>
          </div>
        )}
      </div>
    </div>
  )
}
