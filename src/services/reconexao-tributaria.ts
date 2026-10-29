import { supabase } from '@/lib/supabase/client'
import {
  consultarContribuintesTributario,
  consultarImoveisTributario,
  ContribuinteTributario,
  ImovelTributario,
} from '@/services/tributario'

export interface DebitoOrigemRef {
  idOrigem: number
  setorOrigem: string
}

export interface DebitoCadastralInfo {
  crc: number | null
  nome: string
  cpfCnpj: string
  inscricao: string
  endereco?: string
  bairro?: string
  telefonesCadastrais?: string
  emailCadastral?: string
  telefones?: string | null
  email?: string | null
  areaEdificada?: number | null
  imovel?: ImovelTributario | null
  contribuinte?: ContribuinteTributario | null
  responsaveis?: Array<{
    tipo: 'Proprietário' | 'Compromissário' | 'Posseiro' | 'Outro'
    crc: number
    nome: string
    cpfCnpj: string
  }>
}

// Cache em memória na sessão para não refazer chamadas idênticas
const contribuinteCache = new Map<number, ContribuinteTributario | null>()
const imovelCache = new Map<number, ImovelTributario | null>()

/**
 * Normaliza e busca contribuinte via sistema tributário ou tabela local
 */
export async function resolverContribuintePorCrc(
  crc: number,
): Promise<ContribuinteTributario | null> {
  if (!crc || crc <= 0) return null
  if (contribuinteCache.has(crc)) {
    return contribuinteCache.get(crc)!
  }

  // 1. Tentar tabela local primeiro para agilidade
  try {
    const { data: localData } = await supabase
      .from('Contribuintes')
      .select('*')
      .eq('CRC', crc)
      .maybeSingle()

    const local = localData as any
    if (local && local.Nome) {
      const parsed: ContribuinteTributario = {
        CRC: Number(local.CRC),
        Nome: local.Nome,
        CgcCpf: local.CgcCpf,
        TpPessoa: local.TpPessoa,
        Email: local.Email,
        Telefones: local.Telefones,
        situacao_cadastral: local.situacao_cadastral,
        data_situacao_cadastral: local.data_situacao_cadastral,
        obito_provavel: local.obito_provavel,
        assertiva_divergencia_nome: local.assertiva_divergencia_nome,
        assertiva_ultimo_protocolo: local.assertiva_ultimo_protocolo,
      } as any
      contribuinteCache.set(crc, parsed)
      return parsed
    }
  } catch (err) {
    console.warn('Erro ao ler contribuinte local:', err)
  }

  // 2. Chamar a nova consulta tributária "Contribuintes" com @Crc
  try {
    const resp = await consultarContribuintesTributario({ crc })
    if (resp.sucesso && resp.dados && resp.dados.length > 0) {
      const item = resp.dados[0]
      contribuinteCache.set(crc, item)

      // Salvar/sincronizar na tabela Contribuintes local para que contatos e consultas funcionem
      await supabase.rpc('sync_contribuinte_tributario', {
        p_crc: Number(item.CRC),
        p_nome: item.Nome || '',
        p_cgccpf: item.CgcCpf || '',
        p_tppessoa: item.TpPessoa || null,
        p_email: item.Email || null,
        p_telefones: item.Telefones || null,
      })

      return item
    }
  } catch (err) {
    console.error(`Erro ao consultar contribuinte CRC ${crc} na API tributária:`, err)
  }

  contribuinteCache.set(crc, null)
  return null
}

/**
 * Consulta imóvel via API tributária "Imoveis" por IdFisico
 */
export async function resolverImovelPorIdFisico(
  idFisico: number,
): Promise<ImovelTributario | null> {
  if (!idFisico || idFisico <= 0) return null
  if (imovelCache.has(idFisico)) {
    return imovelCache.get(idFisico)!
  }

  try {
    const resp = await consultarImoveisTributario({ idFisico })
    if (resp.sucesso && resp.dados && resp.dados.length > 0) {
      const item = resp.dados[0]
      imovelCache.set(idFisico, item)

      // Se retornou CrcProprietario, sincronizar proprietário se possível
      if (item.CrcProprietario && item.NomeProprietario) {
        await supabase.rpc('sync_contribuinte_tributario', {
          p_crc: Number(item.CrcProprietario),
          p_nome: item.NomeProprietario,
          p_cgccpf: item.CpfCnpjProprietario || '',
          p_tppessoa: null,
          p_email: null,
          p_telefones: null,
        })
      }

      return item
    }
  } catch (err) {
    console.error(`Erro ao consultar imóvel IdFisico ${idFisico} na API tributária:`, err)
  }

  imovelCache.set(idFisico, null)
  return null
}

/**
 * Resolve os dados cadastrais (Contribuinte / Imóvel) a partir do par SetorOrigem + IdOrigem.
 * - SetorOrigem "Contribuinte" -> IdOrigem é o CRC
 * - SetorOrigem "Imobiliario" -> IdOrigem é o IdFisico
 */
export async function resolverDadosCadastrais(
  setorOrigem: string,
  idOrigem: number,
): Promise<DebitoCadastralInfo> {
  const isImobiliario =
    setorOrigem?.toLowerCase() === 'imobiliario' || setorOrigem?.toLowerCase() === 'imobiliário'

  if (isImobiliario) {
    // 1. Verificar primeiro no banco local: Fisicos -> Fisico_outros -> Contribuintes
    try {
      const { data: fisLocal } = await supabase
        .from('Fisicos')
        .select(`
          IdFisico,
          Inscricao,
          SituacaoFisico,
          ImovelEndereco,
          ImovelCep,
          ImovelBairro,
          Fisico_outros (
            Crc,
            EhPrincipal,
            DtSaida,
            Contribuintes (
              CRC,
              Nome,
              CgcCpf,
              Telefones,
              Email
            )
          )
        `)
        .eq('IdFisico', idOrigem)
        .maybeSingle()

      if (fisLocal) {
        const outros = (fisLocal.Fisico_outros as any[]) || []
        // Priorizar o principal ativo (sem DtSaida ou DtSaida nula)
        let principal = outros.find((o) => {
          const ep = String(o.EhPrincipal || '')
            .trim()
            .toUpperCase()
          return !o.DtSaida && ['S', 'SIM', '1', 'TRUE', 'P', 'PRINCIPAL'].includes(ep)
        })
        if (!principal) {
          principal = outros.find((o) => !o.DtSaida) || outros[0]
        }

        const contrib = principal?.Contribuintes
        const inscricao = fisLocal.Inscricao || `Imóvel #${idOrigem}`
        const nome = contrib?.Nome || null
        const cpfCnpj = contrib?.CgcCpf || null

        // Se encontrou dados consistentes no banco local, retornar de imediato
        if (nome && cpfCnpj) {
          return {
            crc: contrib?.CRC ? Number(contrib.CRC) : principal?.Crc ? Number(principal.Crc) : null,
            nome,
            cpfCnpj,
            inscricao,
            endereco: fisLocal.ImovelEndereco || undefined,
            bairro: fisLocal.ImovelBairro || undefined,
            telefonesCadastrais: contrib?.Telefones || undefined,
            emailCadastral: contrib?.Email || undefined,
            telefones: contrib?.Telefones || null,
            email: contrib?.Email || null,
            contribuinte: contrib
              ? {
                  CRC: contrib.CRC,
                  Nome: contrib.Nome,
                  CgcCpf: contrib.CgcCpf,
                  Telefones: contrib.Telefones,
                  Email: contrib.Email,
                }
              : null,
            responsaveis: outros.map((o) => ({
              tipo: (o.EhPrincipal === 'S' ? 'Proprietário' : 'Outro') as
                | 'Proprietário'
                | 'Outro'
                | 'Compromissário'
                | 'Posseiro',
              crc: Number(o.Crc),
              nome: o.Contribuintes?.Nome || `CRC ${o.Crc}`,
              cpfCnpj: o.Contribuintes?.CgcCpf || '',
            })),
          }
        }
      }
    } catch (e) {
      console.warn(`Erro na leitura local de Fisicos para IdFisico ${idOrigem}:`, e)
    }

    const imovel = await resolverImovelPorIdFisico(idOrigem)
    if (imovel) {
      const responsaveis: DebitoCadastralInfo['responsaveis'] = []
      if (imovel.CrcProprietario) {
        responsaveis.push({
          tipo: 'Proprietário',
          crc: Number(imovel.CrcProprietario),
          nome: imovel.NomeProprietario || `CRC ${imovel.CrcProprietario}`,
          cpfCnpj: imovel.CpfCnpjProprietario || '',
        })
      }
      if (imovel.CrcCompromissario) {
        responsaveis.push({
          tipo: 'Compromissário',
          crc: Number(imovel.CrcCompromissario),
          nome: imovel.NomeCompromissario || `CRC ${imovel.CrcCompromissario}`,
          cpfCnpj: imovel.CpfCnpjCompromissario || '',
        })
      }
      if (imovel.CrcPosseiro) {
        responsaveis.push({
          tipo: 'Posseiro',
          crc: Number(imovel.CrcPosseiro),
          nome: imovel.NomePosseiro || `CRC ${imovel.CrcPosseiro}`,
          cpfCnpj: imovel.CpfCnpjPosseiro || '',
        })
      }

      // Principal é o proprietário ou primeiro responsável
      const principalCrc =
        imovel.CrcProprietario || imovel.CrcCompromissario || imovel.CrcPosseiro || null
      const principalNome =
        imovel.NomeProprietario ||
        imovel.NomeCompromissario ||
        imovel.NomePosseiro ||
        `Imóvel #${idOrigem}`
      const principalCpf =
        imovel.CpfCnpjProprietario ||
        imovel.CpfCnpjCompromissario ||
        imovel.CpfCnpjPosseiro ||
        '---'

      // Se temos o CRC, podemos buscar dados cadastrais adicionais do contribuinte
      let contrib: ContribuinteTributario | null = null
      if (principalCrc) {
        contrib = await resolverContribuintePorCrc(principalCrc)
      }

      return {
        crc: principalCrc ? Number(principalCrc) : null,
        nome: contrib?.Nome || principalNome,
        cpfCnpj: contrib?.CgcCpf || principalCpf,
        inscricao: imovel.NovaInscricao || imovel.InscrFisico || `Imóvel #${idOrigem}`,
        endereco: imovel.EnderecoCompleto || `${imovel.Logradouro || ''}, ${imovel.Numero || ''}`,
        bairro: imovel.Bairro || '',
        telefonesCadastrais: contrib?.Telefones || undefined,
        emailCadastral: contrib?.Email || undefined,
        telefones: contrib?.Telefones || null,
        email: contrib?.Email || null,
        imovel,
        contribuinte: contrib,
        responsaveis,
      }
    }

    return {
      crc: null,
      nome: `Imóvel #${idOrigem}`,
      cpfCnpj: '---',
      inscricao: `Imóvel #${idOrigem}`,
      telefones: null,
      email: null,
    }
  }

  // Setor "Contribuinte" ou padrão
  const contrib = await resolverContribuintePorCrc(idOrigem)
  if (contrib) {
    return {
      crc: Number(contrib.CRC),
      nome: contrib.Nome || `Contribuinte #${idOrigem}`,
      cpfCnpj: contrib.CgcCpf || '---',
      inscricao: `CRC ${contrib.CRC}`,
      endereco: contrib.EnderecoCompleto || `${contrib.Logradouro || ''}, ${contrib.Numero || ''}`,
      bairro: contrib.Bairro || '',
      telefonesCadastrais: contrib.Telefones || undefined,
      emailCadastral: contrib.Email || undefined,
      telefones: contrib.Telefones || null,
      email: contrib.Email || null,
      contribuinte: contrib,
      responsaveis: [
        {
          tipo: 'Proprietário',
          crc: Number(contrib.CRC),
          nome: contrib.Nome || '',
          cpfCnpj: contrib.CgcCpf || '',
        },
      ],
    }
  }

  return {
    crc: idOrigem,
    nome: `Contribuinte #${idOrigem}`,
    cpfCnpj: '---',
    inscricao: `CRC ${idOrigem}`,
    telefones: null,
    email: null,
  }
}

/**
 * Resolve em lote referências de débito (SetorOrigem + IdOrigem)
 * Para acelerar listagens de carteira sem congelar a tela
 */
export async function resolverLoteDadosCadastrais(
  itens: Array<{ idOrigem: number; setorOrigem: string }>,
  concorrencia = 4,
): Promise<Map<string, DebitoCadastralInfo>> {
  const resultado = new Map<string, DebitoCadastralInfo>()
  const queue = [...itens]

  async function worker() {
    while (queue.length > 0) {
      const item = queue.shift()
      if (!item) break
      const key = `${item.setorOrigem}:${item.idOrigem}`
      if (resultado.has(key)) continue
      try {
        const info = await resolverDadosCadastrais(item.setorOrigem, item.idOrigem)
        resultado.set(key, info)
      } catch (e) {
        console.error(`Erro ao resolver ${key}:`, e)
      }
    }
  }

  const workers = Array.from({ length: Math.min(concorrencia, itens.length) }, () => worker())
  await Promise.all(workers)
  return resultado
}
