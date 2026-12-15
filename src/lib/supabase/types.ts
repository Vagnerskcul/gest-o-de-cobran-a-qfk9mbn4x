// AVOID UPDATING THIS FILE DIRECTLY. It is automatically generated.
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '14.4'
  }
  public: {
    Tables: {
      acoes_carteira: {
        Row: {
          carteira_id: string | null
          created_at: string
          data_agendada: string | null
          id: string
          status: string
          template_id: string | null
          tipo_acao: string
        }
        ComputedFields: never
        Insert: {
          carteira_id?: string | null
          created_at?: string
          data_agendada?: string | null
          id?: string
          status?: string
          template_id?: string | null
          tipo_acao: string
        }
        Update: {
          carteira_id?: string | null
          created_at?: string
          data_agendada?: string | null
          id?: string
          status?: string
          template_id?: string | null
          tipo_acao?: string
        }
        Relationships: [
          {
            foreignKeyName: 'acoes_carteira_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
        ]
      }
      baixas_carteira_itens: {
        Row: {
          carteira_item_id: string
          created_at: string
          data_pagamento: string
          id: string
          observacao: string | null
          origem_baixa: string | null
          valor_pago: number
        }
        ComputedFields: never
        Insert: {
          carteira_item_id: string
          created_at?: string
          data_pagamento?: string
          id?: string
          observacao?: string | null
          origem_baixa?: string | null
          valor_pago?: number
        }
        Update: {
          carteira_item_id?: string
          created_at?: string
          data_pagamento?: string
          id?: string
          observacao?: string | null
          origem_baixa?: string | null
          valor_pago?: number
        }
        Relationships: [
          {
            foreignKeyName: 'baixas_carteira_itens_carteira_item_id_fkey'
            columns: ['carteira_item_id']
            isOneToOne: false
            referencedRelation: 'carteira_itens'
            referencedColumns: ['id']
          },
        ]
      }
      campanhas: {
        Row: {
          canal: string
          cancelar_solicitado: boolean
          carteira_id: string | null
          completed_at: string | null
          created_at: string
          filtros_aplicados: Json | null
          id: string
          lote_atual: number
          lote_intervalo_minutos: number
          lote_tamanho: number
          mensagem_preview: string | null
          nome: string
          proxima_execucao: string | null
          status: string
          template_id: string | null
          template_nome: string | null
          tipo_remessa: string | null
          total_enviados: number
          total_falhas: number
          total_lotes: number
          total_processados: number
          total_selecionados: number
          total_sem_contato: number
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          canal: string
          cancelar_solicitado?: boolean
          carteira_id?: string | null
          completed_at?: string | null
          created_at?: string
          filtros_aplicados?: Json | null
          id?: string
          lote_atual?: number
          lote_intervalo_minutos?: number
          lote_tamanho?: number
          mensagem_preview?: string | null
          nome: string
          proxima_execucao?: string | null
          status?: string
          template_id?: string | null
          template_nome?: string | null
          tipo_remessa?: string | null
          total_enviados?: number
          total_falhas?: number
          total_lotes?: number
          total_processados?: number
          total_selecionados?: number
          total_sem_contato?: number
          user_id?: string | null
        }
        Update: {
          canal?: string
          cancelar_solicitado?: boolean
          carteira_id?: string | null
          completed_at?: string | null
          created_at?: string
          filtros_aplicados?: Json | null
          id?: string
          lote_atual?: number
          lote_intervalo_minutos?: number
          lote_tamanho?: number
          mensagem_preview?: string | null
          nome?: string
          proxima_execucao?: string | null
          status?: string
          template_id?: string | null
          template_nome?: string | null
          tipo_remessa?: string | null
          total_enviados?: number
          total_falhas?: number
          total_lotes?: number
          total_processados?: number
          total_selecionados?: number
          total_sem_contato?: number
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'campanhas_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
        ]
      }
      carteira_itens: {
        Row: {
          carteira_id: string
          created_at: string
          detalhes: Json | null
          exercicio_mais_antigo: number | null
          exercicio_mais_recente: number | null
          id: string
          id_origem: number
          qtd_parcelas: number
          setor_origem: string
          total_debito: number
        }
        ComputedFields: never
        Insert: {
          carteira_id: string
          created_at?: string
          detalhes?: Json | null
          exercicio_mais_antigo?: number | null
          exercicio_mais_recente?: number | null
          id?: string
          id_origem: number
          qtd_parcelas?: number
          setor_origem: string
          total_debito?: number
        }
        Update: {
          carteira_id?: string
          created_at?: string
          detalhes?: Json | null
          exercicio_mais_antigo?: number | null
          exercicio_mais_recente?: number | null
          id?: string
          id_origem?: number
          qtd_parcelas?: number
          setor_origem?: string
          total_debito?: number
        }
        Relationships: [
          {
            foreignKeyName: 'carteira_itens_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
        ]
      }
      carteira_usuarios: {
        Row: {
          carteira_id: string
          created_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          carteira_id: string
          created_at?: string
          user_id: string
        }
        Update: {
          carteira_id?: string
          created_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: 'carteira_usuarios_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
        ]
      }
      carteiras: {
        Row: {
          created_at: string
          filtros_origem: Json | null
          id: string
          nome: string
          origem_criacao: string | null
          responsavel: string | null
          status: string
          tipo_agrupamento: string | null
          total_cadastros: number | null
          total_valor: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          filtros_origem?: Json | null
          id?: string
          nome: string
          origem_criacao?: string | null
          responsavel?: string | null
          status?: string
          tipo_agrupamento?: string | null
          total_cadastros?: number | null
          total_valor?: number | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          filtros_origem?: Json | null
          id?: string
          nome?: string
          origem_criacao?: string | null
          responsavel?: string | null
          status?: string
          tipo_agrupamento?: string | null
          total_cadastros?: number | null
          total_valor?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      configuracoes_sms: {
        Row: {
          created_at: string
          id: string
          numero_origem: string
          provedor: string
          token: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          numero_origem?: string
          provedor?: string
          token?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          numero_origem?: string
          provedor?: string
          token?: string
          updated_at?: string
        }
        Relationships: []
      }
      configuracoes_smtp: {
        Row: {
          created_at: string
          from_email: string
          from_name: string
          host: string
          id: string
          password: string
          port: number
          secure: boolean
          updated_at: string
          user_email: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          from_email?: string
          from_name?: string
          host?: string
          id?: string
          password?: string
          port?: number
          secure?: boolean
          updated_at?: string
          user_email?: string
        }
        Update: {
          created_at?: string
          from_email?: string
          from_name?: string
          host?: string
          id?: string
          password?: string
          port?: number
          secure?: boolean
          updated_at?: string
          user_email?: string
        }
        Relationships: []
      }
      contatos: {
        Row: {
          atualizado_em: string | null
          classificacao: string | null
          contribuinte_crc: number
          created_at: string
          hotphone: boolean | null
          id: string
          nao_perturbe: boolean | null
          operadora: string | null
          origem: string | null
          principal: boolean | null
          raw_detalhes: Json | null
          tipo: string
          tipo_vinculo: string | null
          ultimo_contato: string | null
          valido: boolean | null
          valor: string
          whatsapp: boolean | null
        }
        ComputedFields: never
        Insert: {
          atualizado_em?: string | null
          classificacao?: string | null
          contribuinte_crc: number
          created_at?: string
          hotphone?: boolean | null
          id?: string
          nao_perturbe?: boolean | null
          operadora?: string | null
          origem?: string | null
          principal?: boolean | null
          raw_detalhes?: Json | null
          tipo: string
          tipo_vinculo?: string | null
          ultimo_contato?: string | null
          valido?: boolean | null
          valor: string
          whatsapp?: boolean | null
        }
        Update: {
          atualizado_em?: string | null
          classificacao?: string | null
          contribuinte_crc?: number
          created_at?: string
          hotphone?: boolean | null
          id?: string
          nao_perturbe?: boolean | null
          operadora?: string | null
          origem?: string | null
          principal?: boolean | null
          raw_detalhes?: Json | null
          tipo?: string
          tipo_vinculo?: string | null
          ultimo_contato?: string | null
          valido?: boolean | null
          valor?: string
          whatsapp?: boolean | null
        }
        Relationships: [
          {
            foreignKeyName: 'contatos_contribuinte_crc_fkey'
            columns: ['contribuinte_crc']
            isOneToOne: false
            referencedRelation: 'Contribuintes'
            referencedColumns: ['CRC']
          },
        ]
      }
      Contribuintes: {
        Row: {
          assertiva_consultado_em: string | null
          assertiva_dados_cadastrais: Json | null
          assertiva_divergencia_nome: string | null
          assertiva_ultimo_protocolo: string | null
          CgcCpf: string | null
          CRC: number
          created_at: string
          data_situacao_cadastral: string | null
          Email: string | null
          Nome: string | null
          obito_provavel: boolean | null
          situacao_cadastral: string | null
          Telefones: string | null
          TpPessoa: string | null
        }
        ComputedFields: never
        Insert: {
          assertiva_consultado_em?: string | null
          assertiva_dados_cadastrais?: Json | null
          assertiva_divergencia_nome?: string | null
          assertiva_ultimo_protocolo?: string | null
          CgcCpf?: string | null
          CRC?: number
          created_at?: string
          data_situacao_cadastral?: string | null
          Email?: string | null
          Nome?: string | null
          obito_provavel?: boolean | null
          situacao_cadastral?: string | null
          Telefones?: string | null
          TpPessoa?: string | null
        }
        Update: {
          assertiva_consultado_em?: string | null
          assertiva_dados_cadastrais?: Json | null
          assertiva_divergencia_nome?: string | null
          assertiva_ultimo_protocolo?: string | null
          CgcCpf?: string | null
          CRC?: number
          created_at?: string
          data_situacao_cadastral?: string | null
          Email?: string | null
          Nome?: string | null
          obito_provavel?: boolean | null
          situacao_cadastral?: string | null
          Telefones?: string | null
          TpPessoa?: string | null
        }
        Relationships: []
      }
      disparos_campanha: {
        Row: {
          campanha_id: string
          canal: string
          contribuinte_cpf: string | null
          contribuinte_crc: number
          contribuinte_nome: string | null
          created_at: string
          destino: string | null
          id: string
          mensagem_erro: string | null
          meta_message_id: string | null
          payload_enviado: Json | null
          status: string
        }
        ComputedFields: never
        Insert: {
          campanha_id: string
          canal: string
          contribuinte_cpf?: string | null
          contribuinte_crc: number
          contribuinte_nome?: string | null
          created_at?: string
          destino?: string | null
          id?: string
          mensagem_erro?: string | null
          meta_message_id?: string | null
          payload_enviado?: Json | null
          status?: string
        }
        Update: {
          campanha_id?: string
          canal?: string
          contribuinte_cpf?: string | null
          contribuinte_crc?: number
          contribuinte_nome?: string | null
          created_at?: string
          destino?: string | null
          id?: string
          mensagem_erro?: string | null
          meta_message_id?: string | null
          payload_enviado?: Json | null
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: 'disparos_campanha_campanha_id_fkey'
            columns: ['campanha_id']
            isOneToOne: false
            referencedRelation: 'campanhas'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'disparos_campanha_contribuinte_crc_fkey'
            columns: ['contribuinte_crc']
            isOneToOne: false
            referencedRelation: 'Contribuintes'
            referencedColumns: ['CRC']
          },
        ]
      }
      disparos_meta: {
        Row: {
          acao_id: string | null
          carteira_id: string | null
          carteira_item_id: string | null
          contribuinte_crc: number | null
          created_at: string
          debito_id: number | null
          id: string
          mensagem_erro: string | null
          meta_message_id: string | null
          payload_enviado: Json | null
          status: string
          telefone_destino: string | null
          tipo: string | null
        }
        ComputedFields: never
        Insert: {
          acao_id?: string | null
          carteira_id?: string | null
          carteira_item_id?: string | null
          contribuinte_crc?: number | null
          created_at?: string
          debito_id?: number | null
          id?: string
          mensagem_erro?: string | null
          meta_message_id?: string | null
          payload_enviado?: Json | null
          status?: string
          telefone_destino?: string | null
          tipo?: string | null
        }
        Update: {
          acao_id?: string | null
          carteira_id?: string | null
          carteira_item_id?: string | null
          contribuinte_crc?: number | null
          created_at?: string
          debito_id?: number | null
          id?: string
          mensagem_erro?: string | null
          meta_message_id?: string | null
          payload_enviado?: Json | null
          status?: string
          telefone_destino?: string | null
          tipo?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'disparos_meta_acao_id_fkey'
            columns: ['acao_id']
            isOneToOne: false
            referencedRelation: 'acoes_carteira'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'disparos_meta_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'disparos_meta_carteira_item_id_fkey'
            columns: ['carteira_item_id']
            isOneToOne: false
            referencedRelation: 'carteira_itens'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'disparos_meta_contribuinte_crc_fkey'
            columns: ['contribuinte_crc']
            isOneToOne: false
            referencedRelation: 'Contribuintes'
            referencedColumns: ['CRC']
          },
        ]
      }
      email_templates: {
        Row: {
          assunto: string
          attachment_name: string | null
          attachment_type: string | null
          attachment_url: string | null
          cabecalho_url: string | null
          corpo: string
          created_at: string
          cta_buttons: Json | null
          id: string
          mapeamento_variaveis: Json | null
          nome: string
          rodape_assinatura: string | null
          tem_anexo: boolean | null
        }
        ComputedFields: never
        Insert: {
          assunto: string
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          cabecalho_url?: string | null
          corpo: string
          created_at?: string
          cta_buttons?: Json | null
          id?: string
          mapeamento_variaveis?: Json | null
          nome: string
          rodape_assinatura?: string | null
          tem_anexo?: boolean | null
        }
        Update: {
          assunto?: string
          attachment_name?: string | null
          attachment_type?: string | null
          attachment_url?: string | null
          cabecalho_url?: string | null
          corpo?: string
          created_at?: string
          cta_buttons?: Json | null
          id?: string
          mapeamento_variaveis?: Json | null
          nome?: string
          rodape_assinatura?: string | null
          tem_anexo?: boolean | null
        }
        Relationships: []
      }
      fisico: {
        Row: {
          ano_construcao: number | null
          ano_inicio_tributacao: number | null
          area_comum: number | null
          area_edificada: number | null
          area_edificada_anterior: number | null
          area_nao_edificavel: number | null
          area_ocupada: number | null
          area_terreno: number | null
          area_total_construida: number | null
          carta_habitacao: string | null
          cobranca: string | null
          complemento_numero_antigo: string | null
          complemento_numero_futuro: string | null
          crc_compromissario: number | null
          crc_fisico: number | null
          crc_posseiro: number | null
          crc_proprietario: number | null
          ctm: string | null
          desconto_aposentado: string | null
          diferenca_area: number | null
          dt_alteracao: string | null
          dt_habitese: string | null
          dt_implantacao: string | null
          dt_transcricao: string | null
          englobamento: string | null
          entrega_complemento: string | null
          entrega_complemento_numero: string | null
          entrega_numero: string | null
          fracao_ideal_fisico: number | null
          id_cartorio: number | null
          id_cep_entrega: number | null
          id_condominio: number | null
          id_faceda_quadra: number | null
          id_fisico: number
          id_fisico_empreendimento: number | null
          id_imobiliaria: number | null
          id_lancamento: number | null
          id_loteamento: number | null
          id_tipode_entrega: number | null
          imovel_complemento: string | null
          imovel_complemento_numero: string | null
          imovel_lotes: string | null
          imovel_numero: string | null
          imovel_quadra: string | null
          inscr_anterior: string | null
          inscr_fisico: string | null
          lado_logradouro: string | null
          lote: string | null
          matricula: string | null
          nova_inscricao: string | null
          numero_antigo: string | null
          numero_futuro: string | null
          observacao: string | null
          origem: string | null
          pontos: number | null
          qtd_pavimentos: number | null
          qtd_pontos: number | null
          qtd_testada: number | null
          quadra: string | null
          recuo_comercial: number | null
          recuo_residencial: number | null
          situacao_fisico: string | null
          testada: number | null
          testada_conservacao: number | null
          testada_iluminacao: number | null
          testada_limpeza: number | null
          tp_construcao: string | null
          transcricao: string | null
          unidade: string | null
          usar_pontuacao: string | null
          usr_alteracao: string | null
          vagas_cobertas: number | null
          vagas_descobertas: number | null
          vinculo: string | null
          zoneamento: string | null
        }
        ComputedFields: never
        Insert: {
          ano_construcao?: number | null
          ano_inicio_tributacao?: number | null
          area_comum?: number | null
          area_edificada?: number | null
          area_edificada_anterior?: number | null
          area_nao_edificavel?: number | null
          area_ocupada?: number | null
          area_terreno?: number | null
          area_total_construida?: number | null
          carta_habitacao?: string | null
          cobranca?: string | null
          complemento_numero_antigo?: string | null
          complemento_numero_futuro?: string | null
          crc_compromissario?: number | null
          crc_fisico?: number | null
          crc_posseiro?: number | null
          crc_proprietario?: number | null
          ctm?: string | null
          desconto_aposentado?: string | null
          diferenca_area?: number | null
          dt_alteracao?: string | null
          dt_habitese?: string | null
          dt_implantacao?: string | null
          dt_transcricao?: string | null
          englobamento?: string | null
          entrega_complemento?: string | null
          entrega_complemento_numero?: string | null
          entrega_numero?: string | null
          fracao_ideal_fisico?: number | null
          id_cartorio?: number | null
          id_cep_entrega?: number | null
          id_condominio?: number | null
          id_faceda_quadra?: number | null
          id_fisico: number
          id_fisico_empreendimento?: number | null
          id_imobiliaria?: number | null
          id_lancamento?: number | null
          id_loteamento?: number | null
          id_tipode_entrega?: number | null
          imovel_complemento?: string | null
          imovel_complemento_numero?: string | null
          imovel_lotes?: string | null
          imovel_numero?: string | null
          imovel_quadra?: string | null
          inscr_anterior?: string | null
          inscr_fisico?: string | null
          lado_logradouro?: string | null
          lote?: string | null
          matricula?: string | null
          nova_inscricao?: string | null
          numero_antigo?: string | null
          numero_futuro?: string | null
          observacao?: string | null
          origem?: string | null
          pontos?: number | null
          qtd_pavimentos?: number | null
          qtd_pontos?: number | null
          qtd_testada?: number | null
          quadra?: string | null
          recuo_comercial?: number | null
          recuo_residencial?: number | null
          situacao_fisico?: string | null
          testada?: number | null
          testada_conservacao?: number | null
          testada_iluminacao?: number | null
          testada_limpeza?: number | null
          tp_construcao?: string | null
          transcricao?: string | null
          unidade?: string | null
          usar_pontuacao?: string | null
          usr_alteracao?: string | null
          vagas_cobertas?: number | null
          vagas_descobertas?: number | null
          vinculo?: string | null
          zoneamento?: string | null
        }
        Update: {
          ano_construcao?: number | null
          ano_inicio_tributacao?: number | null
          area_comum?: number | null
          area_edificada?: number | null
          area_edificada_anterior?: number | null
          area_nao_edificavel?: number | null
          area_ocupada?: number | null
          area_terreno?: number | null
          area_total_construida?: number | null
          carta_habitacao?: string | null
          cobranca?: string | null
          complemento_numero_antigo?: string | null
          complemento_numero_futuro?: string | null
          crc_compromissario?: number | null
          crc_fisico?: number | null
          crc_posseiro?: number | null
          crc_proprietario?: number | null
          ctm?: string | null
          desconto_aposentado?: string | null
          diferenca_area?: number | null
          dt_alteracao?: string | null
          dt_habitese?: string | null
          dt_implantacao?: string | null
          dt_transcricao?: string | null
          englobamento?: string | null
          entrega_complemento?: string | null
          entrega_complemento_numero?: string | null
          entrega_numero?: string | null
          fracao_ideal_fisico?: number | null
          id_cartorio?: number | null
          id_cep_entrega?: number | null
          id_condominio?: number | null
          id_faceda_quadra?: number | null
          id_fisico?: number
          id_fisico_empreendimento?: number | null
          id_imobiliaria?: number | null
          id_lancamento?: number | null
          id_loteamento?: number | null
          id_tipode_entrega?: number | null
          imovel_complemento?: string | null
          imovel_complemento_numero?: string | null
          imovel_lotes?: string | null
          imovel_numero?: string | null
          imovel_quadra?: string | null
          inscr_anterior?: string | null
          inscr_fisico?: string | null
          lado_logradouro?: string | null
          lote?: string | null
          matricula?: string | null
          nova_inscricao?: string | null
          numero_antigo?: string | null
          numero_futuro?: string | null
          observacao?: string | null
          origem?: string | null
          pontos?: number | null
          qtd_pavimentos?: number | null
          qtd_pontos?: number | null
          qtd_testada?: number | null
          quadra?: string | null
          recuo_comercial?: number | null
          recuo_residencial?: number | null
          situacao_fisico?: string | null
          testada?: number | null
          testada_conservacao?: number | null
          testada_iluminacao?: number | null
          testada_limpeza?: number | null
          tp_construcao?: string | null
          transcricao?: string | null
          unidade?: string | null
          usar_pontuacao?: string | null
          usr_alteracao?: string | null
          vagas_cobertas?: number | null
          vagas_descobertas?: number | null
          vinculo?: string | null
          zoneamento?: string | null
        }
        Relationships: []
      }
      Fisico_outros: {
        Row: {
          Crc: number | null
          created_at: string
          DtEntrada: string | null
          DtSaida: string | null
          EhPrincipal: string | null
          Identificacao: string
          IdFisico: number | null
          IdFisicoOutro: number
        }
        ComputedFields: never
        Insert: {
          Crc?: number | null
          created_at?: string
          DtEntrada?: string | null
          DtSaida?: string | null
          EhPrincipal?: string | null
          Identificacao: string
          IdFisico?: number | null
          IdFisicoOutro?: number
        }
        Update: {
          Crc?: number | null
          created_at?: string
          DtEntrada?: string | null
          DtSaida?: string | null
          EhPrincipal?: string | null
          Identificacao?: string
          IdFisico?: number | null
          IdFisicoOutro?: number
        }
        Relationships: [
          {
            foreignKeyName: 'Fisico_outros_Crc_fkey'
            columns: ['Crc']
            isOneToOne: false
            referencedRelation: 'Contribuintes'
            referencedColumns: ['CRC']
          },
          {
            foreignKeyName: 'Fisico_outros_IdFisico_fkey'
            columns: ['IdFisico']
            isOneToOne: false
            referencedRelation: 'Fisicos'
            referencedColumns: ['IdFisico']
          },
        ]
      }
      Fisicos: {
        Row: {
          AreaEdificada: number | null
          AreaTerreno: number | null
          CodZona: string | null
          created_at: string
          IdFisico: number
          IdLoteamento: string | null
          ImovelBairro: string | null
          ImovelCep: string | null
          ImovelEndereco: string | null
          ImovelLoteamento: string | null
          ImovelLotes: string | null
          ImovelQuadra: string | null
          Inscricao: string | null
          Matricula: string | null
          SituacaoFisico: string | null
          TpConstrucao: string | null
        }
        ComputedFields: never
        Insert: {
          AreaEdificada?: number | null
          AreaTerreno?: number | null
          CodZona?: string | null
          created_at?: string
          IdFisico?: number
          IdLoteamento?: string | null
          ImovelBairro?: string | null
          ImovelCep?: string | null
          ImovelEndereco?: string | null
          ImovelLoteamento?: string | null
          ImovelLotes?: string | null
          ImovelQuadra?: string | null
          Inscricao?: string | null
          Matricula?: string | null
          SituacaoFisico?: string | null
          TpConstrucao?: string | null
        }
        Update: {
          AreaEdificada?: number | null
          AreaTerreno?: number | null
          CodZona?: string | null
          created_at?: string
          IdFisico?: number
          IdLoteamento?: string | null
          ImovelBairro?: string | null
          ImovelCep?: string | null
          ImovelEndereco?: string | null
          ImovelLoteamento?: string | null
          ImovelLotes?: string | null
          ImovelQuadra?: string | null
          Inscricao?: string | null
          Matricula?: string | null
          SituacaoFisico?: string | null
          TpConstrucao?: string | null
        }
        Relationships: []
      }
      historico_importacoes: {
        Row: {
          data_importacao: string
          id: string
          nome_arquivo: string
          quantidade_registros: number
          status_processamento: string
          tipo_operacao: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          data_importacao?: string
          id?: string
          nome_arquivo: string
          quantidade_registros?: number
          status_processamento: string
          tipo_operacao: string
          user_id?: string | null
        }
        Update: {
          data_importacao?: string
          id?: string
          nome_arquivo?: string
          quantidade_registros?: number
          status_processamento?: string
          tipo_operacao?: string
          user_id?: string | null
        }
        Relationships: []
      }
      logs_higienizacao: {
        Row: {
          acao: string
          contribuinte_crc: number | null
          created_at: string
          detalhes: Json | null
          id: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          acao: string
          contribuinte_crc?: number | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          user_id?: string | null
        }
        Update: {
          acao?: string
          contribuinte_crc?: number | null
          created_at?: string
          detalhes?: Json | null
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'logs_higienizacao_contribuinte_crc_fkey'
            columns: ['contribuinte_crc']
            isOneToOne: false
            referencedRelation: 'Contribuintes'
            referencedColumns: ['CRC']
          },
        ]
      }
      parcelamentos: {
        Row: {
          carteira_id: string | null
          contribuinte_crc: number | null
          contribuinte_nome: string | null
          created_at: string
          data_contrato: string
          detalhes: Json | null
          id: string
          id_origem: number | null
          numero_acordo: string | null
          numero_parcelas: number
          setor_origem: string | null
          status: string
          updated_at: string
          valor_total: number
        }
        ComputedFields: never
        Insert: {
          carteira_id?: string | null
          contribuinte_crc?: number | null
          contribuinte_nome?: string | null
          created_at?: string
          data_contrato?: string
          detalhes?: Json | null
          id?: string
          id_origem?: number | null
          numero_acordo?: string | null
          numero_parcelas?: number
          setor_origem?: string | null
          status?: string
          updated_at?: string
          valor_total?: number
        }
        Update: {
          carteira_id?: string | null
          contribuinte_crc?: number | null
          contribuinte_nome?: string | null
          created_at?: string
          data_contrato?: string
          detalhes?: Json | null
          id?: string
          id_origem?: number | null
          numero_acordo?: string | null
          numero_parcelas?: number
          setor_origem?: string | null
          status?: string
          updated_at?: string
          valor_total?: number
        }
        Relationships: [
          {
            foreignKeyName: 'parcelamentos_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'parcelamentos_contribuinte_crc_fkey'
            columns: ['contribuinte_crc']
            isOneToOne: false
            referencedRelation: 'Contribuintes'
            referencedColumns: ['CRC']
          },
        ]
      }
      perfis: {
        Row: {
          ativo: boolean | null
          cpf: string | null
          created_at: string
          email: string | null
          id: string
          nome: string
          role: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          cpf?: string | null
          created_at?: string
          email?: string | null
          id: string
          nome: string
          role?: string
        }
        Update: {
          ativo?: boolean | null
          cpf?: string | null
          created_at?: string
          email?: string | null
          id?: string
          nome?: string
          role?: string
        }
        Relationships: []
      }
      processos_enriquecimento: {
        Row: {
          carteira_id: string | null
          crcs: Json | null
          created_at: string
          id: string
          quantidade_registros: number | null
          status: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          carteira_id?: string | null
          crcs?: Json | null
          created_at?: string
          id?: string
          quantidade_registros?: number | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          carteira_id?: string | null
          crcs?: Json | null
          created_at?: string
          id?: string
          quantidade_registros?: number | null
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'processos_enriquecimento_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
        ]
      }
      rotinas_cobranca: {
        Row: {
          ativo: boolean | null
          configuracao: Json | null
          created_at: string
          descricao: string | null
          id: string
          nome: string
          tipo: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ativo?: boolean | null
          configuracao?: Json | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome: string
          tipo: string
          updated_at?: string
        }
        Update: {
          ativo?: boolean | null
          configuracao?: Json | null
          created_at?: string
          descricao?: string | null
          id?: string
          nome?: string
          tipo?: string
          updated_at?: string
        }
        Relationships: []
      }
      sms_templates: {
        Row: {
          created_at: string
          id: string
          mapeamento_variaveis: Json | null
          nome: string
          texto: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          mapeamento_variaveis?: Json | null
          nome: string
          texto: string
        }
        Update: {
          created_at?: string
          id?: string
          mapeamento_variaveis?: Json | null
          nome?: string
          texto?: string
        }
        Relationships: []
      }
      tipos_mensagem: {
        Row: {
          created_at: string
          id: string
          nome: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          nome: string
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
        }
        Relationships: []
      }
      Tributos: {
        Row: {
          Abreviacao: string | null
          created_at: string
          Descricao: string | null
          IdTributo: number
        }
        ComputedFields: never
        Insert: {
          Abreviacao?: string | null
          created_at?: string
          Descricao?: string | null
          IdTributo?: number
        }
        Update: {
          Abreviacao?: string | null
          created_at?: string
          Descricao?: string | null
          IdTributo?: number
        }
        Relationships: []
      }
      whatsapp_templates: {
        Row: {
          created_at: string
          header_media_url: string | null
          header_type: string | null
          id: string
          mapeamento_variaveis: Json | null
          nome_meta: string
          parameter_format: string | null
          texto_completo: string | null
          tipo_id: string | null
          variaveis: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          header_media_url?: string | null
          header_type?: string | null
          id?: string
          mapeamento_variaveis?: Json | null
          nome_meta: string
          parameter_format?: string | null
          texto_completo?: string | null
          tipo_id?: string | null
          variaveis?: Json | null
        }
        Update: {
          created_at?: string
          header_media_url?: string | null
          header_type?: string | null
          id?: string
          mapeamento_variaveis?: Json | null
          nome_meta?: string
          parameter_format?: string | null
          texto_completo?: string | null
          tipo_id?: string | null
          variaveis?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: 'whatsapp_templates_tipo_id_fkey'
            columns: ['tipo_id']
            isOneToOne: false
            referencedRelation: 'tipos_mensagem'
            referencedColumns: ['id']
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      bulk_associate_debitos: {
        Args: { p_carteira_id: string; p_debito_ids: number[] }
        Returns: Json
      }
      can_manage_carteiras: { Args: { p_user_id?: string }; Returns: boolean }
      create_user_by_admin: {
        Args: {
          p_cpf: string
          p_email: string
          p_nome: string
          p_password: string
          p_role: string
        }
        Returns: Json
      }
      delete_user_by_admin: { Args: { p_user_id: string }; Returns: undefined }
      get_advanced_reports: {
        Args: {
          p_carteira_id?: string
          p_end_date?: string
          p_start_date?: string
        }
        Returns: Json
      }
      get_arrecadacao_reports:
        | {
            Args: { p_end_date?: string; p_start_date?: string }
            Returns: Json
          }
        | {
            Args: {
              p_carteira_id?: string
              p_end_date?: string
              p_start_date?: string
            }
            Returns: Json
          }
      get_campanha_all_crcs:
        | {
            Args: {
              p_contact_filter?: string
              p_cpf?: string
              p_search?: string
            }
            Returns: {
              crc: number
            }[]
          }
        | {
            Args: {
              p_contact_filter?: string
              p_cpf?: string
              p_crcs?: number[]
              p_search?: string
            }
            Returns: {
              crc: number
            }[]
          }
        | {
            Args: {
              p_contact_filter?: string
              p_cpf?: string
              p_crcs?: number[]
              p_email_filter?: string
              p_phone_filter?: string
              p_search?: string
            }
            Returns: {
              crc: number
            }[]
          }
      get_contribuintes_campanha:
        | {
            Args: {
              p_contact_filter?: string
              p_cpf?: string
              p_limit?: number
              p_offset?: number
              p_search?: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_contact_filter?: string
              p_cpf?: string
              p_crcs?: number[]
              p_limit?: number
              p_offset?: number
              p_search?: string
            }
            Returns: Json
          }
        | {
            Args: {
              p_contact_filter?: string
              p_cpf?: string
              p_crcs?: number[]
              p_email_filter?: string
              p_limit?: number
              p_offset?: number
              p_phone_filter?: string
              p_search?: string
            }
            Returns: Json
          }
      get_crcs_by_carteira: {
        Args: { p_carteira_id: string }
        Returns: {
          crc: number
        }[]
      }
      get_enriquecimento_all_crcs: {
        Args: {
          p_carteira_ids?: string[]
          p_contact_filter?: string
          p_cpf?: string
          p_search?: string
        }
        Returns: {
          crc: number
        }[]
      }
      get_enriquecimento_export: {
        Args: {
          p_carteira_ids?: string[]
          p_contact_filter?: string
          p_cpf?: string
          p_search?: string
        }
        Returns: {
          cgccpf: string
          crc: number
        }[]
      }
      get_parcelas_by_groups: {
        Args: { p_groups: Json }
        Returns: {
          id_parcela: number
        }[]
      }
      is_admin: { Args: { p_user_id?: string }; Returns: boolean }
      is_user_on_carteira: {
        Args: { p_carteira_id: string; p_user_id?: string }
        Returns: boolean
      }
      limpar_dados_importacao: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      merge_carteiras:
        | {
            Args: {
              new_name: string
              new_responsavel: string
              new_status: string
              wallet_ids: string[]
            }
            Returns: string
          }
        | {
            Args: {
              new_name: string
              new_responsavel: string
              new_status: string
              new_user_id?: string
              wallet_ids: string[]
            }
            Returns: string
          }
      process_baixas_batch: {
        Args: { p_user_id: string; payload: Json }
        Returns: Json
      }
      refresh_mat_view_debitos: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      reset_debt_data: { Args: Record<PropertyKey, never>; Returns: undefined }
      reset_user_password_by_admin: {
        Args: { p_new_password: string; p_user_id: string }
        Returns: Json
      }
      show_limit: { Args: Record<PropertyKey, never>; Returns: number }
      show_trgm: { Args: { '': string }; Returns: string[] }
      sync_contribuinte_tributario: {
        Args: {
          p_cgccpf: string
          p_crc: number
          p_email?: string
          p_nome: string
          p_telefones?: string
          p_tppessoa?: string
        }
        Returns: Json
      }
      sync_fisico_tributario: {
        Args: {
          p_area_edificada?: number
          p_area_terreno?: number
          p_cod_zona?: string
          p_id_fisico: number
          p_id_loteamento?: string
          p_imovel_bairro?: string
          p_imovel_cep?: string
          p_imovel_endereco?: string
          p_imovel_loteamento?: string
          p_imovel_lotes?: string
          p_imovel_quadra?: string
          p_inscricao?: string
          p_matricula?: string
          p_situacao_fisico?: string
          p_tp_construcao?: string
        }
        Returns: Json
      }
      unlock_stuck_campanhas: {
        Args: { stuck_minutes?: number }
        Returns: Json
      }
      update_user_by_admin: {
        Args: {
          p_ativo?: boolean
          p_nome: string
          p_role: string
          p_user_id: string
        }
        Returns: Json
      }
    }
    Enums: {
      [_ in never]: never
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, 'public'>]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Views'])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema['Tables'] & DefaultSchema['Views'])
    ? (DefaultSchema['Tables'] & DefaultSchema['Views'])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema['Tables']
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables']
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions['schema']]['Tables'][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema['Tables']
    ? DefaultSchema['Tables'][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema['Enums']
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums']
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions['schema']]['Enums'][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema['Enums']
    ? DefaultSchema['Enums'][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema['CompositeTypes']
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes']
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions['schema']]['CompositeTypes'][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema['CompositeTypes']
    ? DefaultSchema['CompositeTypes'][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
