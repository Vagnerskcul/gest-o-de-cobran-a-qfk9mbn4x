import React from 'react'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Separator } from '@/components/ui/separator'
import { ContribuinteTributario, ImovelTributario } from '@/services/tributario'
import {
  User,
  Building,
  MapPin,
  Phone,
  Mail,
  Calendar,
  Layers,
  ArrowUpRight,
  Receipt,
  AlertTriangle,
  Skull,
} from 'lucide-react'
import { formatCurrency } from '@/lib/utils'

export interface DetalhesCadastraisSheetProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  contribuinte?: ContribuinteTributario | null
  imovel?: ImovelTributario | null
  debitosProprios?: Array<{
    idGuia?: number | string
    exercicio?: string | number
    tributo?: string
    valor?: number
    status?: string
  }>
  debitosImovel?: Array<{
    idGuia?: number | string
    exercicio?: string | number
    tributo?: string
    valor?: number
    status?: string
  }>
  onSelectCrc?: (crc: number) => void
  onSelectIdFisico?: (idFisico: number) => void
}

function formatDate(val?: string | null): string {
  if (!val) return 'Não informada'
  // Suporta YYYY-MM-DD ou datas ISO
  try {
    const raw = String(val).split('T')[0]
    const parts = raw.split('-')
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`
    }
  } catch {
    /* intentionally ignored */
  }
  return String(val)
}

function formatCpfCnpj(val?: string | null): string {
  if (!val) return 'Não informado'
  const clean = String(val).replace(/\D/g, '')
  if (clean.length === 11) {
    return clean.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4')
  }
  if (clean.length === 14) {
    return clean.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, '$1.$2.$3/$4-$5')
  }
  return val
}

export function DetalhesCadastraisSheet({
  open,
  onOpenChange,
  contribuinte,
  imovel,
  debitosProprios = [],
  debitosImovel = [],
  onSelectCrc,
  onSelectIdFisico,
}: DetalhesCadastraisSheetProps) {
  const isContribuinteView = !!contribuinte && !imovel
  const isImovelView = !!imovel

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent className="w-full sm:max-w-xl md:max-w-2xl overflow-y-auto">
        <SheetHeader className="mb-4">
          <div className="flex items-center gap-2">
            {isImovelView ? (
              <Building className="w-5 h-5 text-primary" />
            ) : (
              <User className="w-5 h-5 text-primary" />
            )}
            <SheetTitle>
              {isImovelView
                ? `Imóvel: ${imovel?.NovaInscricao || imovel?.InscrFisico || `#${imovel?.IdFisico}`}`
                : `Contribuinte: ${contribuinte?.Nome || `CRC ${contribuinte?.CRC}`}`}
            </SheetTitle>
          </div>
          <SheetDescription>
            {isImovelView
              ? `Cadastro Imobiliário ID #${imovel?.IdFisico} no sistema tributário.`
              : `Cadastro de Contribuinte CRC #${contribuinte?.CRC} no sistema tributário.`}
          </SheetDescription>
        </SheetHeader>

        <div className="space-y-6 text-sm">
          {/* SEÇÃO IMÓVEL */}
          {imovel && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-slate-800 flex items-center gap-2">
                  <Building className="w-4 h-4 text-primary" /> Dados do Imóvel
                </h4>
                <Badge variant="outline" className="font-mono">
                  ID Físico: {imovel.IdFisico}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div>
                  <span className="text-muted-foreground block">Inscrição Imobiliária:</span>
                  <span className="font-mono font-medium text-slate-900">
                    {imovel.NovaInscricao || imovel.InscrFisico || 'N/I'}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Tipo / Situação:</span>
                  <span className="font-medium text-slate-900">
                    {imovel.TipoImovel || 'N/I'}{' '}
                    {imovel.SituacaoFisico ? `(${imovel.SituacaoFisico})` : ''}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground block">Endereço Completo:</span>
                  <span className="font-medium text-slate-900 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    {imovel.EnderecoCompleto ||
                      `${imovel.TipoLogradouro || ''} ${imovel.Logradouro || ''}, ${imovel.Numero || 'S/N'} ${imovel.Complemento || ''} - ${imovel.Bairro || ''} ${imovel.Cep ? `CEP: ${imovel.Cep}` : ''}`}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Área Terreno Total:</span>
                  <span className="font-medium text-slate-900">
                    {imovel.AreaTerrenoTotal != null ? `${imovel.AreaTerrenoTotal} m²` : 'N/I'}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Área Total Construída:</span>
                  <span className="font-medium text-slate-900">
                    {imovel.AreaTotalConstruida != null || imovel.AreaEdificada != null
                      ? `${imovel.AreaTotalConstruida ?? imovel.AreaEdificada} m²`
                      : 'N/I'}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Ano Construção / Pavimentos:</span>
                  <span className="font-medium text-slate-900">
                    {imovel.AnoConstrucao || 'N/I'}{' '}
                    {imovel.QtdPavimentos ? `(${imovel.QtdPavimentos} pav.)` : ''}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Matrícula / CTM:</span>
                  <span className="font-mono font-medium text-slate-900">
                    {imovel.Matricula || imovel.Ctm || 'N/I'}
                  </span>
                </div>
              </div>

              {/* Responsáveis do Imóvel (Proprietário, Compromissário, Posseiro) */}
              <div className="mt-4 pt-3 border-t border-slate-200">
                <span className="text-xs font-semibold uppercase text-slate-500 block mb-2">
                  Responsáveis Vinculados ao Imóvel
                </span>
                <div className="space-y-2">
                  {imovel.CrcProprietario && (
                    <div className="bg-white p-2.5 rounded border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Badge className="bg-blue-600 text-[10px] py-0 px-1.5">
                            Proprietário
                          </Badge>
                          <span className="font-semibold text-slate-900 text-xs">
                            {imovel.NomeProprietario || `CRC ${imovel.CrcProprietario}`}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          CRC: {imovel.CrcProprietario} • CPF/CNPJ:{' '}
                          {formatCpfCnpj(imovel.CpfCnpjProprietario)}
                        </p>
                      </div>
                      {onSelectCrc && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-primary"
                          onClick={() => onSelectCrc(Number(imovel.CrcProprietario))}
                        >
                          Ver Contribuinte <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                        </Button>
                      )}
                    </div>
                  )}

                  {imovel.CrcCompromissario && (
                    <div className="bg-white p-2.5 rounded border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Badge className="bg-purple-600 text-[10px] py-0 px-1.5">
                            Compromissário
                          </Badge>
                          <span className="font-semibold text-slate-900 text-xs">
                            {imovel.NomeCompromissario || `CRC ${imovel.CrcCompromissario}`}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          CRC: {imovel.CrcCompromissario} • CPF/CNPJ:{' '}
                          {formatCpfCnpj(imovel.CpfCnpjCompromissario)}
                        </p>
                      </div>
                      {onSelectCrc && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-primary"
                          onClick={() => onSelectCrc(Number(imovel.CrcCompromissario))}
                        >
                          Ver Contribuinte <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                        </Button>
                      )}
                    </div>
                  )}

                  {imovel.CrcPosseiro && (
                    <div className="bg-white p-2.5 rounded border border-slate-200 flex items-center justify-between">
                      <div>
                        <div className="flex items-center gap-1.5">
                          <Badge className="bg-amber-600 text-[10px] py-0 px-1.5">Posseiro</Badge>
                          <span className="font-semibold text-slate-900 text-xs">
                            {imovel.NomePosseiro || `CRC ${imovel.CrcPosseiro}`}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          CRC: {imovel.CrcPosseiro} • CPF/CNPJ:{' '}
                          {formatCpfCnpj(imovel.CpfCnpjPosseiro)}
                        </p>
                      </div>
                      {onSelectCrc && (
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs text-primary"
                          onClick={() => onSelectCrc(Number(imovel.CrcPosseiro))}
                        >
                          Ver Contribuinte <ArrowUpRight className="w-3.5 h-3.5 ml-1" />
                        </Button>
                      )}
                    </div>
                  )}

                  {!imovel.CrcProprietario && !imovel.CrcCompromissario && !imovel.CrcPosseiro && (
                    <p className="text-xs text-muted-foreground italic">
                      Nenhum responsável direto vinculado neste registro.
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* SEÇÃO CONTRIBUINTE */}
          {contribuinte && (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h4 className="font-semibold text-slate-800 flex items-center gap-2">
                  <User className="w-4 h-4 text-primary" /> Dados do Contribuinte
                </h4>
                <Badge variant="outline" className="font-mono">
                  CRC: {contribuinte.CRC}
                </Badge>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="col-span-2">
                  <span className="text-muted-foreground block">Nome / Razão Social:</span>
                  <span className="font-semibold text-slate-900 text-sm">
                    {contribuinte.Nome || 'N/I'}
                  </span>
                  {contribuinte.NomeFantasia && (
                    <span className="text-muted-foreground text-[11px] block">
                      Fantasia: {contribuinte.NomeFantasia}
                    </span>
                  )}
                </div>
                <div>
                  <span className="text-muted-foreground block">CPF / CNPJ:</span>
                  <span className="font-mono font-medium text-slate-900">
                    {formatCpfCnpj(contribuinte.CgcCpf)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">Tipo Pessoa / Situação:</span>
                  <span className="font-medium text-slate-900">
                    {contribuinte.TpPessoa === 'J' ? 'Jurídica' : 'Física'}{' '}
                    {(contribuinte as any).situacao_cadastral || contribuinte.Situacao
                      ? `• ${(contribuinte as any).situacao_cadastral || contribuinte.Situacao}`
                      : ''}
                  </span>
                </div>

                {/* Alerta de divergência ou óbito provável (Regra 4) */}
                {((contribuinte as any).obito_provavel ||
                  (contribuinte as any).assertiva_divergencia_nome) && (
                  <div className="col-span-2 p-2.5 bg-amber-50 border border-amber-300 rounded-md text-xs space-y-1 text-amber-900">
                    {(contribuinte as any).obito_provavel && (
                      <div className="flex items-center gap-1.5 text-rose-700 font-bold">
                        <Skull className="w-3.5 h-3.5" />
                        Alerta: Óbito Provável identificado pela Assertiva!
                      </div>
                    )}
                    {(contribuinte as any).assertiva_divergencia_nome && (
                      <div className="flex items-start gap-1.5 text-amber-900">
                        <AlertTriangle className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
                        <span>{(contribuinte as any).assertiva_divergencia_nome}</span>
                      </div>
                    )}
                  </div>
                )}
                <div>
                  <span className="text-muted-foreground block">Data de Nascimento:</span>
                  <span className="font-medium text-slate-900 flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-muted-foreground" />
                    {formatDate(contribuinte.DtNascimento)}
                  </span>
                </div>
                <div>
                  <span className="text-muted-foreground block">RG / Inscr. Estadual:</span>
                  <span className="font-medium text-slate-900">
                    {contribuinte.RgInscrEstadual || 'N/I'}
                  </span>
                </div>
                <div className="col-span-2">
                  <span className="text-muted-foreground block">Endereço Cadastral:</span>
                  <span className="font-medium text-slate-900 flex items-center gap-1 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                    {contribuinte.EnderecoCompleto ||
                      `${contribuinte.Logradouro || ''}, ${contribuinte.Numero || 'S/N'} ${contribuinte.Complemento || ''} - ${contribuinte.Bairro || ''}, ${contribuinte.Cidade || ''} / ${contribuinte.Estado || ''}`}
                  </span>
                </div>
                <div className="col-span-2 pt-2 border-t border-slate-200">
                  <span className="text-muted-foreground block mb-1">
                    Contatos Informados no Cadastro:
                  </span>
                  <div className="flex flex-wrap gap-4 text-xs">
                    {contribuinte.Telefones && (
                      <span className="inline-flex items-center gap-1 text-slate-800">
                        <Phone className="w-3.5 h-3.5 text-emerald-600" />
                        {contribuinte.Telefones}
                      </span>
                    )}
                    {contribuinte.Email && (
                      <span className="inline-flex items-center gap-1 text-slate-800">
                        <Mail className="w-3.5 h-3.5 text-blue-600" />
                        {contribuinte.Email}
                      </span>
                    )}
                    {!contribuinte.Telefones && !contribuinte.Email && (
                      <span className="text-muted-foreground italic">
                        Sem telefone/e-mail no cadastro base.
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* SEÇÃO DÉBITOS DO IMÓVEL (SetorOrigem "Imobiliario" e IdOrigem = IdFisico) */}
          {debitosImovel && debitosImovel.length > 0 && (
            <div className="border border-amber-200 rounded-lg p-3 bg-amber-50/50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-amber-900 uppercase flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-amber-700" />
                  Débitos do Imóvel ({debitosImovel.length})
                </span>
                <span className="text-xs font-bold text-amber-900">
                  Total:{' '}
                  {formatCurrency(
                    debitosImovel.reduce((acc, d) => acc + (Number(d.valor) || 0), 0),
                  )}
                </span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {debitosImovel.map((d, i) => (
                  <div
                    key={i}
                    className="flex justify-between items-center text-xs bg-white p-2 rounded border border-amber-100"
                  >
                    <div>
                      <span className="font-mono text-slate-800">Guia #{d.idGuia || 'N/I'}</span>
                      <span className="text-muted-foreground ml-2">
                        {d.tributo || 'IPTU'} ({d.exercicio || 'N/I'})
                      </span>
                    </div>
                    <span className="font-bold text-amber-800">
                      {formatCurrency(Number(d.valor) || 0)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* SEÇÃO DÉBITOS PRÓPRIOS (SetorOrigem "Contribuinte" e IdOrigem = CRC) */}
          {debitosProprios && debitosProprios.length > 0 && (
            <div className="border border-blue-200 rounded-lg p-3 bg-blue-50/50">
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-semibold text-blue-900 uppercase flex items-center gap-1.5">
                  <Receipt className="w-3.5 h-3.5 text-blue-700" />
                  Débitos Próprios do Contribuinte ({debitosProprios.length})
                </span>
                <span className="text-xs font-bold text-blue-900">
                  Total:{' '}
                  {formatCurrency(
                    debitosProprios.reduce((acc, d) => acc + (Number(d.valor) || 0), 0),
                  )}
                </span>
              </div>
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {debitosProprios.map((d, i) => (
                  <div
                    key={i}
                    className="flex justify-between items-center text-xs bg-white p-2 rounded border border-blue-100"
                  >
                    <div>
                      <span className="font-mono text-slate-800">Guia #{d.idGuia || 'N/I'}</span>
                      <span className="text-muted-foreground ml-2">
                        {d.tributo || 'Tributo'} ({d.exercicio || 'N/I'})
                      </span>
                    </div>
                    <span className="font-bold text-blue-800">
                      {formatCurrency(Number(d.valor) || 0)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}
