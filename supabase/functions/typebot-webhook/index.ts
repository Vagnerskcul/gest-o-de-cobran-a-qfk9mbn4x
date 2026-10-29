import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'npm:@supabase/supabase-js@2'
import { corsHeaders } from '../_shared/cors.ts'
import {
  formatPhone,
  isValidPhone,
  resolveTemplateVariableNames,
  sendWhatsAppTemplateWithFallback,
} from '../_shared/whatsapp-sender.ts'
import {
  CarteiraItemWithCadastral,
  resolveVariableForCarteiraItem,
  replaceVariablesForCarteiraItem,
} from '../_shared/carteira-resolver.ts'
import {
  formatEmailText,
  renderCtaButtonsHtml,
  EmailCtaButton,
} from '../_shared/email-formatter.ts'

interface ContatoItem {
  id: string
  contribuinte_crc: number
  tipo: string
  valor: string
  principal: boolean
  whatsapp: boolean
  tipo_vinculo: string
  classificacao: string
  valido: boolean
  nao_perturbe: boolean
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders })
  }

  try {
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!
    const supabaseKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
    const supabase = createClient(supabaseUrl, supabaseKey)

    const body = await req.json()
    const {
      actionId,
      carteiraId,
      selectedIds,
      tipoAcao,
      destinatario,
      filtroContatos,
      agrupamento,
      templateId,
      isManual,
      contribuinteCrc,
      contatosSelecionados,
      retryActionId,
      isTest,
      testDestination,
      testVariables,
      tipoRemessa,
    } = body

    const WHATSAPP_API_TOKEN = Deno.env.get('WHATSAPP_API_TOKEN')
    const WHATSAPP_PHONE_NUMBER_ID = Deno.env.get('WHATSAPP_PHONE_NUMBER_ID')

    // =========================================================================
    // CASO 1: TESTE RÁPIDO DO TEMPLATE (tela /whatsapp-templates)
    // =========================================================================
    if (isTest) {
      if (!templateId) throw new Error('templateId é obrigatório para teste')

      const { data: template, error: tmplErr } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('id', templateId)
        .single()
      if (tmplErr || !template) throw new Error('Template WhatsApp não encontrado')

      const varNames = resolveTemplateVariableNames(template)
      const testVars = testVariables || {}

      // Preencher valores padrão para teste caso algum esteja em branco
      const variableValues: Record<string, string> = {}
      for (const v of varNames) {
        if (testVars[v] !== undefined && testVars[v] !== '') {
          variableValues[v] = String(testVars[v])
        } else {
          const vLower = v.toLowerCase()
          if (vLower.includes('contribuinte') || vLower.includes('nome')) {
            variableValues[v] = 'Contribuinte Teste'
          } else if (vLower.includes('cadastro') || vLower.includes('inscricao')) {
            variableValues[v] = '12345'
          } else if (vLower.includes('endereco')) {
            variableValues[v] = 'Rua Teste, 100'
          } else if (vLower.includes('tributo')) {
            variableValues[v] = 'IPTU/REFIS'
          } else if (vLower.includes('valor')) {
            variableValues[v] = 'R$ 1.500,00'
          } else {
            variableValues[v] = 'Teste'
          }
        }
      }

      const formattedTo = formatPhone(String(testDestination || ''))
      const headerMediaUrl = body.headerMediaUrl || template.header_media_url

      const sendResult = await sendWhatsAppTemplateWithFallback({
        token: WHATSAPP_API_TOKEN || '',
        phoneId: WHATSAPP_PHONE_NUMBER_ID || '',
        to: formattedTo,
        templateName: template.nome_meta,
        configuredFormat: template.parameter_format,
        headerMediaUrl,
        headerType: template.header_type,
        variableNames: varNames,
        variableValues,
      })

      // Registrar histórico do teste em disparos_meta
      await supabase.from('disparos_meta').insert({
        telefone_destino: formattedTo,
        status: sendResult.ok ? 'Teste_Enviado' : 'Teste_Erro',
        tipo: 'Teste de Template',
        payload_enviado: sendResult.finalPayload,
        mensagem_erro: sendResult.ok
          ? null
          : sendResult.error || (sendResult.metaData ? JSON.stringify(sendResult.metaData) : null),
        meta_message_id: sendResult.metaData?.messages?.[0]?.id || null,
      })

      if (!sendResult.ok) {
        return new Response(
          JSON.stringify({
            success: false,
            error: sendResult.error || 'Erro ao enviar mensagem pela Meta',
            metaResponse: sendResult.metaData,
            payload: sendResult.finalPayload,
            usedFormat: sendResult.usedFormat,
            retried: sendResult.retried,
          }),
          {
            status: 200,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' },
          },
        )
      }

      return new Response(
        JSON.stringify({
          success: true,
          message: 'Teste enviado com sucesso',
          payload: sendResult.finalPayload,
          metaData: sendResult.metaData,
          usedFormat: sendResult.usedFormat,
          retried: sendResult.retried,
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    // =========================================================================
    // CASO 2: DISPARO DE CARTEIRA (INDIVIDUAL OU EM LOTE)
    // =========================================================================
    const actualActionId = actionId || retryActionId
    if (!actualActionId) throw new Error('actionId é obrigatório')

    const { data: acao, error: acaoError } = await supabase
      .from('acoes_carteira')
      .select('*')
      .eq('id', actualActionId)
      .single()
    if (acaoError || !acao) throw new Error('Ação não encontrada')

    const targetCarteiraId = carteiraId || acao.carteira_id
    if (!targetCarteiraId) throw new Error('Ação sem carteira associada')

    const channel = tipoAcao || acao.tipo_acao || 'WhatsApp'
    const tempId = templateId || acao.template_id
    if (!tempId) throw new Error('Template não definido')

    // Carregar template conforme o canal
    let template: any = null
    if (channel === 'WhatsApp') {
      const { data, error } = await supabase
        .from('whatsapp_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      if (error || !data) throw new Error('Template WhatsApp não encontrado')
      template = data
    } else if (channel === 'Email') {
      const { data, error } = await supabase
        .from('email_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      if (error || !data) throw new Error('Template de Email não encontrado')
      template = data
    } else if (channel === 'SMS') {
      const { data, error } = await supabase
        .from('sms_templates')
        .select('*')
        .eq('id', tempId)
        .single()
      if (error || !data) throw new Error('Template de SMS não encontrado')
      template = data
    } else {
      throw new Error(`Canal não suportado: ${channel}`)
    }

    const mapping = template.mapeamento_variaveis || {}
    const varNames = channel === 'WhatsApp' ? resolveTemplateVariableNames(template) : []

    // 1. Identificar os itens de carteira a processar
    // Os IDs recebidos em `selectedIds` podem ser:
    // - UUIDs de public.carteira_itens (coluna id)
    // - Números id_origem de public.carteira_itens (quando a UI passa o número do cadastro/guia)
    let rawIds: any[] = Array.isArray(selectedIds) ? selectedIds : []

    // Buscar os itens de carteira em public.carteira_itens
    let carteiraItensRows: any[] = []

    if (rawIds.length > 0) {
      // Separar UUIDs de números
      const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
      const uuidIds = rawIds.filter((x) => typeof x === 'string' && uuidRegex.test(x))
      const numIds = rawIds
        .map((x) => (typeof x === 'number' ? x : parseInt(String(x), 10)))
        .filter((x) => !isNaN(x))

      if (uuidIds.length > 0) {
        const { data: rowsByUuid } = await supabase
          .from('carteira_itens')
          .select('*')
          .eq('carteira_id', targetCarteiraId)
          .in('id', uuidIds)
        if (rowsByUuid) carteiraItensRows.push(...rowsByUuid)
      }

      if (numIds.length > 0) {
        const { data: rowsByOrigem } = await supabase
          .from('carteira_itens')
          .select('*')
          .eq('carteira_id', targetCarteiraId)
          .in('id_origem', numIds)
        if (rowsByOrigem) {
          // Adiciona evitando duplicatas caso algum já tenha sido pego por uuid
          for (const r of rowsByOrigem) {
            if (!carteiraItensRows.some((existing) => existing.id === r.id)) {
              carteiraItensRows.push(r)
            }
          }
        }
      }
    } else {
      // Se não foram passados selectedIds, processar todos da carteira
      const { data: allRows } = await supabase
        .from('carteira_itens')
        .select('*')
        .eq('carteira_id', targetCarteiraId)
      carteiraItensRows = allRows || []
    }

    if (carteiraItensRows.length === 0) {
      await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)
      return new Response(
        JSON.stringify({
          success: true,
          processed: 0,
          message: 'Nenhum item da carteira encontrado para processamento',
        }),
        {
          status: 200,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        },
      )
    }

    // 2. Resolver dados cadastrais para cada carteira_item
    // Buscamos em Fisicos (com Fisico_outros -> Contribuintes) e Contribuintes direto
    const fisicoIds = carteiraItensRows
      .filter((ci) => (ci.setor_origem || '').toLowerCase().includes('imob'))
      .map((ci) => ci.id_origem)

    const diretoCrcs = carteiraItensRows
      .filter((ci) => !(ci.setor_origem || '').toLowerCase().includes('imob'))
      .map((ci) => ci.id_origem)

    // Mapa de Fisicos
    const fisicosMap = new Map<number, any>()
    if (fisicoIds.length > 0) {
      const CHUNK = 500
      for (let i = 0; i < fisicoIds.length; i += CHUNK) {
        const chunk = fisicoIds.slice(i, i + CHUNK)
        const { data: fRows } = await supabase
          .from('Fisicos')
          .select(`
            IdFisico,
            Inscricao,
            ImovelEndereco,
            ImovelBairro,
            Fisico_outros (
              Crc,
              EhPrincipal,
              DtSaida,
              Contribuintes ( CRC, Nome, CgcCpf, Telefones, Email )
            )
          `)
          .in('IdFisico', chunk)
        if (fRows) {
          fRows.forEach((f: any) => fisicosMap.set(f.IdFisico, f))
        }
      }
    }

    // Coletar CRCs resolvidos para carregar Contribuintes e contatos
    const allCrcsSet = new Set<number>()
    if (contribuinteCrc) allCrcsSet.add(Number(contribuinteCrc))

    for (const crc of diretoCrcs) {
      allCrcsSet.add(Number(crc))
    }

    for (const f of fisicosMap.values()) {
      const outros = f.Fisico_outros || []
      outros.forEach((o: any) => {
        if (o.Crc) allCrcsSet.add(Number(o.Crc))
      })
    }

    // Carregar Contribuintes
    const contribuintesMap = new Map<number, any>()
    const allCrcs = Array.from(allCrcsSet)
    if (allCrcs.length > 0) {
      const CHUNK = 500
      for (let i = 0; i < allCrcs.length; i += CHUNK) {
        const chunk = allCrcs.slice(i, i + CHUNK)
        const { data: cRows } = await supabase
          .from('Contribuintes')
          .select('CRC, Nome, CgcCpf, Telefones, Email')
          .in('CRC', chunk)
        if (cRows) {
          cRows.forEach((c: any) => contribuintesMap.set(c.CRC, c))
        }
      }
    }

    // 3. Carregar contatos em public.contatos
    const contatosByCrc = new Map<number, ContatoItem[]>()
    if (allCrcs.length > 0) {
      const CHUNK = 500
      for (let i = 0; i < allCrcs.length; i += CHUNK) {
        const chunk = allCrcs.slice(i, i + CHUNK)
        const { data: cRows } = await supabase
          .from('contatos')
          .select('*')
          .in('contribuinte_crc', chunk)
        if (cRows) {
          for (const c of cRows as any[]) {
            const crc = Number(c.contribuinte_crc)
            if (!contatosByCrc.has(crc)) contatosByCrc.set(crc, [])
            contatosByCrc.get(crc)!.push(c)
          }
        }
      }
    }

    // 4. Montar objetos consolidados CarteiraItemWithCadastral
    const itemsWithCadastral: CarteiraItemWithCadastral[] = carteiraItensRows.map((ci) => {
      const isImob = (ci.setor_origem || '').toLowerCase().includes('imob')
      let crc: number | null = null
      let nome = 'Contribuinte'
      let cpfCnpj = '---'
      let inscricao = `Cad. #${ci.id_origem}`
      let endereco = ''
      let bairro = ''
      let tributo = ci.setor_origem || 'Tributos'

      if (isImob) {
        const f = fisicosMap.get(Number(ci.id_origem))
        if (f) {
          inscricao = f.Inscricao || `Imóvel #${ci.id_origem}`
          endereco = f.ImovelEndereco || ''
          bairro = f.ImovelBairro || ''

          const outros = f.Fisico_outros || []
          // Selecionar o principal ativo
          let principal = outros.find((o: any) => {
            const ep = String(o.EhPrincipal || '')
              .trim()
              .toUpperCase()
            return !o.DtSaida && ['S', 'SIM', '1', 'TRUE', 'P', 'PRINCIPAL'].includes(ep)
          })
          if (!principal) principal = outros.find((o: any) => !o.DtSaida) || outros[0]

          if (principal) {
            crc = Number(principal.Crc)
            const c = principal.Contribuintes || contribuintesMap.get(crc)
            if (c) {
              nome = c.Nome || nome
              cpfCnpj = c.CgcCpf || cpfCnpj
            }
          }
        }
      } else {
        crc = Number(ci.id_origem)
        const c = contribuintesMap.get(crc)
        if (c) {
          nome = c.Nome || nome
          cpfCnpj = c.CgcCpf || cpfCnpj
          inscricao = `CRC ${crc}`
        }
      }

      // Se passou contribuinteCrc explícito no body (ex: disparo manual)
      if (contribuinteCrc && Number(contribuinteCrc) > 0) {
        crc = Number(contribuinteCrc)
        const c = contribuintesMap.get(crc)
        if (c) {
          nome = c.Nome || nome
          cpfCnpj = c.CgcCpf || cpfCnpj
        }
      }

      return {
        id: ci.id,
        carteira_id: ci.carteira_id,
        id_origem: Number(ci.id_origem),
        setor_origem: ci.setor_origem || 'Imobiliario',
        total_debito: Number(ci.total_debito) || 0,
        qtd_parcelas: Number(ci.qtd_parcelas) || 0,
        exercicio_mais_antigo: ci.exercicio_mais_antigo || null,
        exercicio_mais_recente: ci.exercicio_mais_recente || null,
        detalhes: ci.detalhes || {},
        crc,
        nome,
        cpfCnpj,
        inscricao,
        endereco,
        bairro,
        tributo,
      }
    })

    // 5. Filtrar destinatários por item de carteira conforme regras:
    // - canal: WhatsApp/SMS usa telefones, Email usa email
    // - whatsapp flag, Celular/Fixo, tipo_vinculo, valido, nao_perturbe
    // - filtroContatos: 'todos', 'contribuinte', 'conjuge', 'socios', 'parentes'
    // - destinatario: 'principal', 'todos_ativos', 'todos_com_saida', 'apenas_compromissarios'
    const disparosToInsert: any[] = []
    const dispatchTasks: (() => Promise<void>)[] = []

    for (const item of itemsWithCadastral) {
      let candidateDestinos: string[] = []

      if (isManual && contatosSelecionados && contatosSelecionados.length > 0) {
        candidateDestinos = contatosSelecionados
          .map((v: string) => (channel === 'Email' ? v.trim() : formatPhone(v)))
          .filter(Boolean)
      } else {
        // Obter contatos do CRC
        const crc = item.crc
        const contatos = crc ? contatosByCrc.get(crc) || [] : []

        // Aplicar filtros rigorosos
        const filtered = contatos.filter((c) => {
          // 1. Bloqueio não-perturbe e inválido
          if (c.nao_perturbe === true) return false
          if (c.valido === false) return false

          if (channel === 'Email') {
            return c.tipo === 'email' || String(c.valor).includes('@')
          }

          // Para WhatsApp / SMS:
          // Se for WhatsApp, verificar se é celular/whatsapp
          const isPhoneType = c.tipo !== 'email'
          if (!isPhoneType) return false

          // Regra filtroContatos:
          if (filtroContatos === 'contribuinte') {
            const isTitular =
              c.tipo_vinculo === 'Titular' ||
              c.tipo === 'telefone_celular' ||
              c.tipo === 'telefone_fixo'
            if (!isTitular) return false
          } else if (filtroContatos === 'conjuge') {
            const allowed = ['telefone_celular', 'telefone_fixo', 'celular_conjuge']
            if (
              !allowed.includes(c.tipo) &&
              c.tipo_vinculo !== 'Titular' &&
              c.tipo_vinculo !== 'Cônjuge'
            ) {
              return false
            }
          } else if (filtroContatos === 'socios') {
            const allowed = ['telefone_celular', 'telefone_fixo', 'celular_socio']
            if (
              !allowed.includes(c.tipo) &&
              c.tipo_vinculo !== 'Titular' &&
              c.tipo_vinculo !== 'Sócio'
            ) {
              return false
            }
          } else if (filtroContatos === 'parentes') {
            const forbidden = ['celular_socio']
            if (forbidden.includes(c.tipo) || c.tipo_vinculo === 'Sócio') return false
          }

          // Regra destinatario:
          if (destinatario === 'principal') {
            // Se houver algum marcado como principal=true, priorizar
            // Não bloqueia caso o contribuinte só tenha contatos sem flag
          }

          // Para WhatsApp, preferência por classificação Celular ou flag whatsapp=true ou tipo celular
          if (channel === 'WhatsApp') {
            const isCelular =
              c.classificacao === 'Celular' ||
              c.whatsapp === true ||
              c.tipo.includes('celular') ||
              c.tipo === 'telefone_celular'
            // Se for fixo estrito sem flag whatsapp, ignora
            if (c.classificacao === 'Fixo' && !c.whatsapp) return false
            if (c.tipo === 'telefone_fixo' && !c.whatsapp) return false
          }

          return true
        })

        // Ordenar priorizando principal = true e whatsapp = true
        filtered.sort((a, b) => {
          if (a.principal && !b.principal) return -1
          if (!a.principal && b.principal) return 1
          if (a.whatsapp && !b.whatsapp) return -1
          if (!a.whatsapp && b.whatsapp) return 1
          return 0
        })

        if (destinatario === 'principal' && filtered.length > 0) {
          // Pega apenas o melhor contato
          candidateDestinos = [
            channel === 'Email' ? filtered[0].valor.trim() : formatPhone(filtered[0].valor),
          ].filter(Boolean)
        } else {
          candidateDestinos = filtered
            .map((c) => (channel === 'Email' ? c.valor.trim() : formatPhone(c.valor)))
            .filter(Boolean)
        }

        // Fallback para campos de texto da tabela Contribuintes se nenhum contato na tabela contatos
        if (candidateDestinos.length === 0 && crc) {
          const contrib = contribuintesMap.get(crc)
          if (contrib) {
            if (channel === 'Email' && contrib.Email) {
              candidateDestinos = contrib.Email.split(/[,;/]/)
                .map((e: string) => e.trim())
                .filter(Boolean)
            } else if (channel !== 'Email' && contrib.Telefones) {
              candidateDestinos = contrib.Telefones.split(/[,;/]/)
                .map((t: string) => formatPhone(t))
                .filter((p: string) => isValidPhone(p))
            }
          }
        }
      }

      // Remover duplicatas de destinos para o mesmo item
      const uniqueDestinos = Array.from(new Set(candidateDestinos))

      if (uniqueDestinos.length === 0) {
        // Registrar item sem contato em disparos_meta
        disparosToInsert.push({
          acao_id: actualActionId,
          debito_id: item.id_origem,
          carteira_item_id: item.id,
          contribuinte_crc: item.crc,
          telefone_destino: null,
          tipo: tipoRemessa || 'Cobrança de Carteira',
          status: channel === 'Email' ? 'Sem_Email' : 'Sem_Telefone',
          payload_enviado: null,
          mensagem_erro: 'Nenhum contato válido cadastrado (respeitando bloqueios e canal)',
          carteira_id: targetCarteiraId,
        })
        continue
      }

      // Preparar valores das variáveis
      const variableValues: Record<string, string> = {}
      for (const vName of varNames) {
        variableValues[vName] = resolveVariableForCarteiraItem(mapping, vName, item)
      }

      for (const destino of uniqueDestinos) {
        if (channel === 'WhatsApp') {
          if (!isValidPhone(destino)) {
            disparosToInsert.push({
              acao_id: actualActionId,
              debito_id: item.id_origem,
              carteira_item_id: item.id,
              contribuinte_crc: item.crc,
              telefone_destino: destino,
              tipo: tipoRemessa || 'Cobrança de Carteira',
              status: 'Invalido',
              payload_enviado: null,
              mensagem_erro: 'Telefone inválido (deve conter DDD e 8 ou 9 dígitos)',
              carteira_id: targetCarteiraId,
            })
            continue
          }

          dispatchTasks.push(async () => {
            const sendRes = await sendWhatsAppTemplateWithFallback({
              token: WHATSAPP_API_TOKEN || '',
              phoneId: WHATSAPP_PHONE_NUMBER_ID || '',
              to: destino,
              templateName: template.nome_meta,
              configuredFormat: template.parameter_format,
              headerMediaUrl: template.header_media_url,
              headerType: template.header_type,
              variableNames: varNames,
              variableValues,
            })

            const status = sendRes.ok ? 'Enviado' : 'Erro'
            const metaId = sendRes.metaData?.messages?.[0]?.id || null
            const errMsg = sendRes.ok
              ? null
              : sendRes.error ||
                (sendRes.metaData ? JSON.stringify(sendRes.metaData) : 'Erro Meta API')

            disparosToInsert.push({
              acao_id: actualActionId,
              debito_id: item.id_origem,
              carteira_item_id: item.id,
              contribuinte_crc: item.crc,
              telefone_destino: destino,
              tipo: tipoRemessa || 'Cobrança de Carteira',
              status,
              payload_enviado: sendRes.finalPayload,
              mensagem_erro: errMsg,
              meta_message_id: metaId,
              carteira_id: targetCarteiraId,
            })
          })
        } else if (channel === 'SMS') {
          const smsText = replaceVariablesForCarteiraItem(template.texto || '', mapping, item)
          const payload = { to: destino, text: smsText }
          disparosToInsert.push({
            acao_id: actualActionId,
            debito_id: item.id_origem,
            carteira_item_id: item.id,
            contribuinte_crc: item.crc,
            telefone_destino: destino,
            tipo: tipoRemessa || 'Cobrança de Carteira',
            status: 'Enviado',
            payload_enviado: payload,
            mensagem_erro: null,
            carteira_id: targetCarteiraId,
          })
        } else if (channel === 'Email') {
          const bodyReplaced = replaceVariablesForCarteiraItem(template.corpo || '', mapping, item)
          const subjectReplaced = replaceVariablesForCarteiraItem(
            template.assunto || 'REFIS 2026',
            mapping,
            item,
          )
          const signatureReplaced = template.rodape_assinatura
            ? replaceVariablesForCarteiraItem(template.rodape_assinatura, mapping, item)
            : null
          const ctaButtons: EmailCtaButton[] = Array.isArray(template.cta_buttons)
            ? template.cta_buttons
            : []
          const ctaHtml = renderCtaButtonsHtml(ctaButtons)
          const formattedBodyHtml = formatEmailText(bodyReplaced)
          const combinedBodyHtml = ctaHtml ? `${formattedBodyHtml}\n${ctaHtml}` : formattedBodyHtml

          const payload = {
            to: destino,
            subject: subjectReplaced,
            body: bodyReplaced,
            body_html: combinedBodyHtml,
            cabecalho_url: template.cabecalho_url || null,
            rodape_assinatura: signatureReplaced,
            attachment_url: template.attachment_url || null,
            attachment_name: template.attachment_name || null,
          }

          disparosToInsert.push({
            acao_id: actualActionId,
            debito_id: item.id_origem,
            carteira_item_id: item.id,
            contribuinte_crc: item.crc,
            telefone_destino: destino,
            tipo: tipoRemessa || 'Cobrança de Carteira',
            status: 'Enviado',
            payload_enviado: payload,
            mensagem_erro: null,
            carteira_id: targetCarteiraId,
          })
        }
      }
    }

    // Executar envios com concorrência
    const CONCURRENCY = 15
    for (let i = 0; i < dispatchTasks.length; i += CONCURRENCY) {
      const chunk = dispatchTasks.slice(i, i + CONCURRENCY)
      await Promise.all(chunk.map((fn) => fn()))
    }

    // Gravar histórico consolidado em public.disparos_meta
    if (disparosToInsert.length > 0) {
      const CHUNK = 500
      for (let i = 0; i < disparosToInsert.length; i += CHUNK) {
        const slice = disparosToInsert.slice(i, i + CHUNK)
        const { error: insertError } = await supabase.from('disparos_meta').insert(slice)
        if (insertError) {
          console.error('Erro ao inserir em disparos_meta:', insertError)
        }
      }
    }

    // Marcar ação como concluída
    await supabase.from('acoes_carteira').update({ status: 'Concluída' }).eq('id', actualActionId)

    return new Response(
      JSON.stringify({
        success: true,
        actionId: actualActionId,
        processed: disparosToInsert.length,
        totalItens: itemsWithCadastral.length,
      }),
      {
        status: 200,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      },
    )
  } catch (err: any) {
    console.error('Typebot webhook error:', err)
    return new Response(JSON.stringify({ success: false, error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    })
  }
})
