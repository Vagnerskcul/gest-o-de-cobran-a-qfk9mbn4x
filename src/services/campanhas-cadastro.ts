import { supabase } from '@/lib/supabase/client'

/** Campanha cadastrada (ex.: "IPTU 2027"), que agrupa vários disparos. */
export interface CampanhaCadastro {
  id: string
  nome: string
  descricao: string | null
  ativa: boolean
  created_at: string
  total_disparos: number
  contribuintes_enviados: number
  contribuintes_pendentes: number
  ultimo_disparo_em: string | null
}

/** Disparo (registro de envio) ainda sem campanha cadastrada vinculada. */
export interface DisparoSemCadastro {
  id: string
  nome: string
  canal: 'WhatsApp' | 'Email'
  created_at: string
  total_selecionados: number
  total_enviados: number
  status: string
}

export async function fetchCampanhasCadastro(): Promise<CampanhaCadastro[]> {
  const { data, error } = await (supabase.rpc as any)('get_campanhas_cadastro_resumo')
  if (error || !data) {
    if (error) console.error('Erro ao listar campanhas cadastradas:', error)
    return []
  }
  return (data as any[]).map((r) => ({
    id: r.id,
    nome: r.nome,
    descricao: r.descricao ?? null,
    ativa: r.ativa ?? true,
    created_at: r.created_at,
    total_disparos: Number(r.total_disparos) || 0,
    contribuintes_enviados: Number(r.contribuintes_enviados) || 0,
    contribuintes_pendentes: Number(r.contribuintes_pendentes) || 0,
    ultimo_disparo_em: r.ultimo_disparo_em ?? null,
  }))
}

export async function criarCampanhaCadastro(
  nome: string,
  descricao?: string,
  userId?: string,
): Promise<{ data?: { id: string; nome: string }; error?: string }> {
  const nomeLimpo = nome.trim()
  if (!nomeLimpo) return { error: 'Informe o nome da campanha.' }
  const { data, error } = await (supabase as any)
    .from('campanhas_cadastro')
    .insert({ nome: nomeLimpo, descricao: descricao?.trim() || null, created_by: userId || null })
    .select('id, nome')
    .single()
  if (error) {
    if (String(error.code) === '23505')
      return { error: `Já existe uma campanha chamada "${nomeLimpo}".` }
    return { error: error.message }
  }
  return { data }
}

export async function atualizarCampanhaCadastro(
  id: string,
  patch: { nome?: string; descricao?: string | null; ativa?: boolean },
): Promise<string | null> {
  const { error } = await (supabase as any)
    .from('campanhas_cadastro')
    .update({ ...patch, updated_at: new Date().toISOString() })
    .eq('id', id)
  if (error) {
    if (String(error.code) === '23505') return 'Já existe uma campanha com esse nome.'
    return error.message
  }
  return null
}

export async function fetchDisparosSemCadastro(): Promise<DisparoSemCadastro[]> {
  const { data, error } = await (supabase as any)
    .from('campanhas')
    .select('id, nome, canal, created_at, total_selecionados, total_enviados, status')
    .is('cadastro_id', null)
    .order('created_at', { ascending: false })
    .limit(200)
  if (error || !data) return []
  return data as DisparoSemCadastro[]
}

/** Vincula (ou desvincula, com null) um disparo já feito a uma campanha cadastrada. */
export async function vincularDisparoCadastro(
  disparoId: string,
  cadastroId: string | null,
): Promise<string | null> {
  const { error } = await (supabase as any)
    .from('campanhas')
    .update({ cadastro_id: cadastroId })
    .eq('id', disparoId)
  return error ? error.message : null
}
