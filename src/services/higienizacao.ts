import { supabase } from '@/lib/supabase/client'
import { parsePhones, parseEmails } from '@/lib/parse-contacts'

export interface HigienizacaoResultado {
  totalAnalisados: number
  telefonesNormalizados: number
  duplicadosRemovidos: number
  invalidosRemovidos: number
  novosContatosInseridos: number
  sucesso: boolean
  mensagem: string
}

/**
 * Higieniza telefones e e-mails de um contribuinte específico ou de uma lista de CRCs:
 * 1. Remove duplicatas de contatos (mesmo tipo e mesmo valor)
 * 2. Normaliza formato de telefones (apenas dígitos, DDD + 8 ou 9 dígitos)
 * 3. Valida e-mails (regex padrão) e remove e-mails malformados
 * 4. Puxa dados cadastrais antigos (tabela Contribuintes) se a tabela de contatos estiver vazia
 * 5. Registra auditoria na tabela logs_higienizacao
 */
export async function higienizarContatosContribuintes(
  crcs: number[],
  origemAudit = 'Carteira',
): Promise<HigienizacaoResultado> {
  if (!crcs || crcs.length === 0) {
    return {
      totalAnalisados: 0,
      telefonesNormalizados: 0,
      duplicadosRemovidos: 0,
      invalidosRemovidos: 0,
      novosContatosInseridos: 0,
      sucesso: true,
      mensagem: 'Nenhum contribuinte informado para higienização.',
    }
  }

  let totalAnalisados = 0
  let telefonesNormalizados = 0
  let duplicadosRemovidos = 0
  let invalidosRemovidos = 0
  let novosContatosInseridos = 0

  const chunkSize = 100
  for (let i = 0; i < crcs.length; i += chunkSize) {
    const chunk = crcs.slice(i, i + chunkSize)

    // Buscar contatos atuais
    const { data: contatos } = await supabase
      .from('contatos')
      .select('*')
      .in('contribuinte_crc', chunk)

    // Buscar dados base de contribuintes para fallback
    const { data: contribuintes } = await supabase
      .from('Contribuintes')
      .select('"CRC", "Telefones", "Email"')
      .in('CRC', chunk)

    const contatosByCrc = new Map<number, any[]>()
    if (contatos) {
      contatos.forEach((c) => {
        const list = contatosByCrc.get(Number(c.contribuinte_crc)) || []
        list.push(c)
        contatosByCrc.set(Number(c.contribuinte_crc), list)
      })
    }

    const idsParaDeletar: string[] = []
    const contatosParaAtualizar: Array<{ id: string; valor: string }> = []
    const contatosParaInserir: Array<{
      contribuinte_crc: number
      tipo: string
      valor: string
      origem: string
      principal: boolean
    }> = []

    for (const crc of chunk) {
      totalAnalisados++
      const list = contatosByCrc.get(crc) || []
      const seen = new Set<string>()

      if (list.length === 0) {
        // Fallback: tentar extrair do cadastro base
        const base = contribuintes?.find((cb) => Number(cb.CRC) === crc)
        if (base) {
          const parsedPhones = parsePhones(base.Telefones)
          const parsedEmails = parseEmails(base.Email)

          parsedPhones.forEach((p, idx) => {
            const key = `${p.type}:${p.val}`
            if (!seen.has(key)) {
              seen.add(key)
              contatosParaInserir.push({
                contribuinte_crc: crc,
                tipo: p.type,
                valor: p.val,
                origem: 'Higienização Automática',
                principal: idx === 0,
              })
              novosContatosInseridos++
            }
          })

          parsedEmails.forEach((e, idx) => {
            const key = `${e.type}:${e.val}`
            if (!seen.has(key)) {
              seen.add(key)
              contatosParaInserir.push({
                contribuinte_crc: crc,
                tipo: e.type,
                valor: e.val,
                origem: 'Higienização Automática',
                principal: idx === 0,
              })
              novosContatosInseridos++
            }
          })
        }
      } else {
        // Higienizar contatos já existentes
        for (const c of list) {
          const isPhone = c.tipo.includes('telefone') || c.tipo.includes('celular')
          const isEmail = c.tipo === 'email'

          if (isPhone) {
            const digits = String(c.valor || '').replace(/\D/g, '')
            // Validar comprimento do telefone BR: 10 ou 11 dígitos
            if (digits.length < 10 || digits.length > 11) {
              idsParaDeletar.push(c.id)
              invalidosRemovidos++
              continue
            }
            const key = `${c.tipo}:${digits}`
            if (seen.has(key)) {
              idsParaDeletar.push(c.id)
              duplicadosRemovidos++
              continue
            }
            seen.add(key)
            if (digits !== c.valor) {
              contatosParaAtualizar.push({ id: c.id, valor: digits })
              telefonesNormalizados++
            }
          } else if (isEmail) {
            const trimmed = String(c.valor || '')
              .trim()
              .toLowerCase()
            const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
            if (!emailRegex.test(trimmed)) {
              idsParaDeletar.push(c.id)
              invalidosRemovidos++
              continue
            }
            const key = `email:${trimmed}`
            if (seen.has(key)) {
              idsParaDeletar.push(c.id)
              duplicadosRemovidos++
              continue
            }
            seen.add(key)
            if (trimmed !== c.valor) {
              contatosParaAtualizar.push({ id: c.id, valor: trimmed })
            }
          }
        }
      }
    }

    // Deletar duplicados e inválidos
    if (idsParaDeletar.length > 0) {
      await supabase.from('contatos').delete().in('id', idsParaDeletar)
    }

    // Atualizar normalizados
    for (const item of contatosParaAtualizar) {
      await supabase
        .from('contatos')
        .update({ valor: item.valor, atualizado_em: new Date().toISOString() })
        .eq('id', item.id)
    }

    // Inserir novos
    if (contatosParaInserir.length > 0) {
      await supabase.from('contatos').insert(contatosParaInserir)
    }
  }

  // Registrar auditoria na tabela logs_higienizacao
  try {
    const firstCrc = crcs[0]
    await supabase.from('logs_higienizacao').insert({
      contribuinte_crc: firstCrc || null,
      acao: 'Higienização de Contatos',
      detalhes: {
        origem: origemAudit,
        totalContribuintes: crcs.length,
        telefonesNormalizados,
        duplicadosRemovidos,
        invalidosRemovidos,
        novosContatosInseridos,
      },
    })
  } catch (err) {
    console.warn('Erro ao salvar log de higienização:', err)
  }

  return {
    totalAnalisados,
    telefonesNormalizados,
    duplicadosRemovidos,
    invalidosRemovidos,
    novosContatosInseridos,
    sucesso: true,
    mensagem: `Higienização concluída: ${telefonesNormalizados} telefones normalizados, ${duplicadosRemovidos} duplicados removidos, ${invalidosRemovidos} inválidos removidos, ${novosContatosInseridos} novos contatos extraídos do cadastro.`,
  }
}

/**
 * Adiciona manualmente um contato para um contribuinte com auditoria
 */
export async function adicionarContatoManual(params: {
  contribuinteCrc: number
  tipo: string
  valor: string
  principal?: boolean
  origemAudit?: string
}) {
  const { contribuinteCrc, tipo, valor, principal = false, origemAudit = 'Manual' } = params

  const cleanValor =
    tipo.includes('telefone') || tipo.includes('celular') ? valor.replace(/\D/g, '') : valor.trim()

  const { data, error } = await supabase
    .from('contatos')
    .insert({
      contribuinte_crc: contribuinteCrc,
      tipo,
      valor: cleanValor,
      principal,
      origem: 'Manual',
    })
    .select()
    .single()

  if (error) throw error

  // Registrar auditoria
  try {
    await supabase.from('logs_higienizacao').insert({
      contribuinte_crc: contribuinteCrc,
      acao: 'Inclusão de Contato',
      detalhes: {
        tipo,
        valor: cleanValor,
        origem: origemAudit,
      },
    })
  } catch {
    /* intentionally ignored */
  }

  return data
}
