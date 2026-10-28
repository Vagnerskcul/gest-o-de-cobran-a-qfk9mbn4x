import { supabase } from '@/lib/supabase/client'
import {
  consultarContribuintesTributario,
  consultarImoveisTributario,
  ContribuinteTributario,
  ImovelTributario,
} from '@/services/tributario'

export interface BackfillDebitoItem {
  debito_id: number
  idOrigem: number
  setorOrigem: string
  inscricao?: string | null
  nome?: string | null
  cpfCnpj?: string | null
  crc?: number | null
}

export interface BackfillResumo {
  totalSelecionados: number
  totalAtualizados: number
  totalNaoEncontrados: number
  totalErros: number
  detalhesErros: string[]
}

/**
 * Tenta derivar Quadra e Lotes a partir de uma inscrição municipal formatada
 * Exemplo: 7-04-14-01-0003-0203-002 ou 07.04.14...
 */
function derivarQuadraLote(inscricao?: string | null): { quadra?: string; lotes?: string } {
  if (!inscricao) return {}
  const clean = inscricao.trim()
  const parts = clean.split(/[-./ ]+/).filter(Boolean)
  // Formatos comuns: Setor-Quadra-Lote-... ou Subzona-Setor-Quadra-Lote-...
  if (parts.length >= 4) {
    return {
      quadra: parts[2] || undefined,
      lotes: parts[3] || undefined,
    }
  }
  return {}
}

/**
 * Executa o backfill de um único débito imobiliário ou contribuinte
 */
export async function backfillDebito(item: BackfillDebitoItem): Promise<{
  sucesso: boolean
  atualizado: boolean
  naoEncontrado?: boolean
  erro?: string
}> {
  const idOrigem = Number(item.idOrigem)
  if (!idOrigem || idOrigem <= 0) {
    return { sucesso: false, atualizado: false, erro: 'IdOrigem inválido' }
  }

  const isImobiliario =
    !item.setorOrigem ||
    item.setorOrigem.toLowerCase() === 'imobiliario' ||
    item.setorOrigem.toLowerCase() === 'imobiliário'

  try {
    if (isImobiliario) {
      // 1. Consultar a query "Imoveis" na API tributária com @IdFisico = IdOrigem
      const resp = await consultarImoveisTributario({ idFisico: idOrigem })

      if (!resp.sucesso) {
        return {
          sucesso: false,
          atualizado: false,
          erro: resp.erro?.mensagem || 'Falha ao consultar API tributária (Imoveis)',
        }
      }

      if (!resp.dados || resp.dados.length === 0) {
        return { sucesso: true, atualizado: false, naoEncontrado: true }
      }

      const imovel: ImovelTributario = resp.dados[0]

      // Derivar quadra / lotes se não vierem explícitos
      const inscrFinal = imovel.NovaInscricao || imovel.InscrFisico || null
      const derived = derivarQuadraLote(inscrFinal)
      const imovelQuadra = imovel.QuadraLoteamento || derived.quadra || null
      const imovelLotes = imovel.LoteLoteamento || derived.lotes || null

      // Chamar RPC sync_fisico_tributario que PREENCHE APENAS CAMPOS VAZIOS
      const { data: syncRes, error: syncErr } = await (supabase as any).rpc(
        'sync_fisico_tributario',
        {
          p_id_fisico: idOrigem,
          p_situacao_fisico: imovel.SituacaoFisico || null,
          p_inscricao: inscrFinal,
          p_imovel_endereco:
            imovel.EnderecoCompleto ||
            (imovel.Logradouro ? `${imovel.Logradouro}, ${imovel.Numero || ''}` : null),
          p_imovel_cep: imovel.Cep || null,
          p_imovel_bairro: imovel.Bairro || null,
          p_imovel_loteamento: imovel.Loteamento || null,
          p_id_loteamento: null,
          p_imovel_quadra: imovelQuadra,
          p_imovel_lotes: imovelLotes,
          p_area_terreno: imovel.AreaTerrenoTotal || null,
          p_area_edificada: imovel.AreaEdificada || null,
          p_tp_construcao: imovel.TpConstrucao || null,
          p_matricula: imovel.Matricula || null,
          p_cod_zona: imovel.Zoneamento ? String(imovel.Zoneamento) : null,
        },
      )

      if (syncErr) {
        return { sucesso: false, atualizado: false, erro: syncErr.message }
      }

      // Sincronizar também o contribuinte vinculado caso a API tributária tenha retornado
      const principalCrc =
        imovel.CrcProprietario || imovel.CrcCompromissario || imovel.CrcPosseiro || null
      const principalNome =
        imovel.NomeProprietario || imovel.NomeCompromissario || imovel.NomePosseiro || null
      const principalCpf =
        imovel.CpfCnpjProprietario || imovel.CpfCnpjCompromissario || imovel.CpfCnpjPosseiro || null

      if (principalCrc && principalNome) {
        await supabase.rpc('sync_contribuinte_tributario', {
          p_crc: Number(principalCrc),
          p_nome: principalNome,
          p_cgccpf: principalCpf || '',
          p_tppessoa: null,
          p_email: null,
          p_telefones: null,
        })
      }

      return { sucesso: true, atualizado: true }
    } else {
      // SetorOrigem "Contribuinte": consultar query "Contribuintes" com @Crc = IdOrigem
      const resp = await consultarContribuintesTributario({ crc: idOrigem })

      if (!resp.sucesso) {
        return {
          sucesso: false,
          atualizado: false,
          erro: resp.erro?.mensagem || 'Falha ao consultar API tributária (Contribuintes)',
        }
      }

      if (!resp.dados || resp.dados.length === 0) {
        return { sucesso: true, atualizado: false, naoEncontrado: true }
      }

      const contrib: ContribuinteTributario = resp.dados[0]

      const { error: syncErr } = await supabase.rpc('sync_contribuinte_tributario', {
        p_crc: Number(contrib.CRC),
        p_nome: contrib.Nome || '',
        p_cgccpf: contrib.CgcCpf || '',
        p_tppessoa: contrib.TpPessoa || null,
        p_email: contrib.Email || null,
        p_telefones: contrib.Telefones || null,
      })

      if (syncErr) {
        return { sucesso: false, atualizado: false, erro: syncErr.message }
      }

      return { sucesso: true, atualizado: true }
    }
  } catch (err: any) {
    return {
      sucesso: false,
      atualizado: false,
      erro: err.message || 'Erro inesperado no backfill',
    }
  }
}

/**
 * Executa o backfill em lotes sequenciais de tamanho pequeno (evitando sobrecarregar a API tributária)
 * Chamando callbacks de progresso a cada item/lote. Erros individuais não interrompem o lote.
 */
export async function executarBackfillEmLote(
  itens: BackfillDebitoItem[],
  onProgress: (current: number, total: number, ultimoItem?: BackfillDebitoItem) => void,
): Promise<BackfillResumo> {
  const resumo: BackfillResumo = {
    totalSelecionados: itens.length,
    totalAtualizados: 0,
    totalNaoEncontrados: 0,
    totalErros: 0,
    detalhesErros: [],
  }

  let index = 0
  for (const item of itens) {
    index++
    onProgress(index, itens.length, item)

    const res = await backfillDebito(item)

    if (res.atualizado) {
      resumo.totalAtualizados++
    } else if (res.naoEncontrado) {
      resumo.totalNaoEncontrados++
    } else {
      resumo.totalErros++
      if (res.erro) {
        resumo.detalhesErros.push(`Cadastro #${item.idOrigem}: ${res.erro}`)
      }
    }
  }

  return resumo
}
