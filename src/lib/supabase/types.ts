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
      acao_debitos: {
        Row: {
          acao_id: string
          debito_id: number
        }
        Insert: {
          acao_id: string
          debito_id: number
        }
        Update: {
          acao_id?: string
          debito_id?: number
        }
        Relationships: [
          {
            foreignKeyName: 'acao_debitos_acao_id_fkey'
            columns: ['acao_id']
            isOneToOne: false
            referencedRelation: 'acoes_carteira'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'acao_debitos_debito_id_fkey'
            columns: ['debito_id']
            isOneToOne: false
            referencedRelation: 'Debitos'
            referencedColumns: ['IdParcela']
          },
        ]
      }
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
      baixas_debitos: {
        Row: {
          created_at: string
          data_pagamento: string | null
          debito_id: number
          id: string
          numero_parcela: number | null
          valor_pago: number
        }
        Insert: {
          created_at?: string
          data_pagamento?: string | null
          debito_id: number
          id?: string
          numero_parcela?: number | null
          valor_pago: number
        }
        Update: {
          created_at?: string
          data_pagamento?: string | null
          debito_id?: number
          id?: string
          numero_parcela?: number | null
          valor_pago?: number
        }
        Relationships: [
          {
            foreignKeyName: 'fk_baixas_debitos_debito'
            columns: ['debito_id']
            isOneToOne: false
            referencedRelation: 'Debitos'
            referencedColumns: ['IdParcela']
          },
        ]
      }
      campanhas: {
        Row: {
          canal: string
          carteira_id: string | null
          completed_at: string | null
          created_at: string
          filtros_aplicados: Json | null
          id: string
          mensagem_preview: string | null
          nome: string
          status: string
          template_id: string | null
          template_nome: string | null
          tipo_remessa: string | null
          total_enviados: number
          total_falhas: number
          total_processados: number
          total_selecionados: number
          total_sem_contato: number
          user_id: string | null
        }
        Insert: {
          canal: string
          carteira_id?: string | null
          completed_at?: string | null
          created_at?: string
          filtros_aplicados?: Json | null
          id?: string
          mensagem_preview?: string | null
          nome: string
          status?: string
          template_id?: string | null
          template_nome?: string | null
          tipo_remessa?: string | null
          total_enviados?: number
          total_falhas?: number
          total_processados?: number
          total_selecionados?: number
          total_sem_contato?: number
          user_id?: string | null
        }
        Update: {
          canal?: string
          carteira_id?: string | null
          completed_at?: string | null
          created_at?: string
          filtros_aplicados?: Json | null
          id?: string
          mensagem_preview?: string | null
          nome?: string
          status?: string
          template_id?: string | null
          template_nome?: string | null
          tipo_remessa?: string | null
          total_enviados?: number
          total_falhas?: number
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
      carteira_debitos: {
        Row: {
          carteira_id: string
          guia_id: number
        }
        Insert: {
          carteira_id: string
          guia_id: number
        }
        Update: {
          carteira_id?: string
          guia_id?: number
        }
        Relationships: [
          {
            foreignKeyName: 'carteira_debitos_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'carteira_debitos_guia_id_fkey'
            columns: ['guia_id']
            isOneToOne: false
            referencedRelation: 'Guias'
            referencedColumns: ['IdGuia']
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
          contribuinte_crc: number
          created_at: string
          id: string
          origem: string | null
          principal: boolean | null
          tipo: string
          valor: string
        }
        Insert: {
          atualizado_em?: string | null
          contribuinte_crc: number
          created_at?: string
          id?: string
          origem?: string | null
          principal?: boolean | null
          tipo: string
          valor: string
        }
        Update: {
          atualizado_em?: string | null
          contribuinte_crc?: number
          created_at?: string
          id?: string
          origem?: string | null
          principal?: boolean | null
          tipo?: string
          valor?: string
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
          CgcCpf: string | null
          CRC: number
          created_at: string
          Email: string | null
          Nome: string | null
          Telefones: string | null
          TpPessoa: string | null
        }
        Insert: {
          CgcCpf?: string | null
          CRC?: number
          created_at?: string
          Email?: string | null
          Nome?: string | null
          Telefones?: string | null
          TpPessoa?: string | null
        }
        Update: {
          CgcCpf?: string | null
          CRC?: number
          created_at?: string
          Email?: string | null
          Nome?: string | null
          Telefones?: string | null
          TpPessoa?: string | null
        }
        Relationships: []
      }
      Debitos: {
        Row: {
          CodTributo: number | null
          created_at: string
          Desconto: number | null
          DtCorrecao: string | null
          ExercicioLancto: number | null
          IdDevedor: number | null
          IdGuia: number
          IdOrigem: number | null
          IdParcela: number
          in_active_wallet: boolean | null
          parcelamento_id: string | null
          SetorDevedor: string | null
          SetorOrigem: string | null
          status: string | null
          Vencto: string | null
          VlrCorrecao: number | null
          VlrHonorarios: number | null
          VlrJuros: number | null
          VlrMulta: number | null
          VlrOriginal: number | null
          VlrParcela: number | null
          VlrTotalGuia: number | null
        }
        Insert: {
          CodTributo?: number | null
          created_at?: string
          Desconto?: number | null
          DtCorrecao?: string | null
          ExercicioLancto?: number | null
          IdDevedor?: number | null
          IdGuia?: number
          IdOrigem?: number | null
          IdParcela: number
          in_active_wallet?: boolean | null
          parcelamento_id?: string | null
          SetorDevedor?: string | null
          SetorOrigem?: string | null
          status?: string | null
          Vencto?: string | null
          VlrCorrecao?: number | null
          VlrHonorarios?: number | null
          VlrJuros?: number | null
          VlrMulta?: number | null
          VlrOriginal?: number | null
          VlrParcela?: number | null
          VlrTotalGuia?: number | null
        }
        Update: {
          CodTributo?: number | null
          created_at?: string
          Desconto?: number | null
          DtCorrecao?: string | null
          ExercicioLancto?: number | null
          IdDevedor?: number | null
          IdGuia?: number
          IdOrigem?: number | null
          IdParcela?: number
          in_active_wallet?: boolean | null
          parcelamento_id?: string | null
          SetorDevedor?: string | null
          SetorOrigem?: string | null
          status?: string | null
          Vencto?: string | null
          VlrCorrecao?: number | null
          VlrHonorarios?: number | null
          VlrJuros?: number | null
          VlrMulta?: number | null
          VlrOriginal?: number | null
          VlrParcela?: number | null
          VlrTotalGuia?: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'Debitos_IdGuia_fkey'
            columns: ['IdGuia']
            isOneToOne: false
            referencedRelation: 'Guias'
            referencedColumns: ['IdGuia']
          },
          {
            foreignKeyName: 'Debitos_imoveis_CodTributo_fkey'
            columns: ['CodTributo']
            isOneToOne: false
            referencedRelation: 'Tributos'
            referencedColumns: ['IdTributo']
          },
          {
            foreignKeyName: 'Debitos_imoveis_IdOrigem_fkey'
            columns: ['IdOrigem']
            isOneToOne: false
            referencedRelation: 'Fisicos'
            referencedColumns: ['IdFisico']
          },
          {
            foreignKeyName: 'Debitos_parcelamento_id_fkey'
            columns: ['parcelamento_id']
            isOneToOne: false
            referencedRelation: 'parcelamentos'
            referencedColumns: ['id']
          },
        ]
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
          contribuinte_crc: number | null
          created_at: string
          debito_id: number | null
          id: string
          mensagem_erro: string | null
          meta_message_id: string | null
          payload_enviado: Json | null
          status: string
          telefone_destino: string | null
        }
        Insert: {
          acao_id?: string | null
          carteira_id?: string | null
          contribuinte_crc?: number | null
          created_at?: string
          debito_id?: number | null
          id?: string
          mensagem_erro?: string | null
          meta_message_id?: string | null
          payload_enviado?: Json | null
          status?: string
          telefone_destino?: string | null
        }
        Update: {
          acao_id?: string | null
          carteira_id?: string | null
          contribuinte_crc?: number | null
          created_at?: string
          debito_id?: number | null
          id?: string
          mensagem_erro?: string | null
          meta_message_id?: string | null
          payload_enviado?: Json | null
          status?: string
          telefone_destino?: string | null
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
            foreignKeyName: 'disparos_meta_contribuinte_crc_fkey'
            columns: ['contribuinte_crc']
            isOneToOne: false
            referencedRelation: 'Contribuintes'
            referencedColumns: ['CRC']
          },
          {
            foreignKeyName: 'disparos_meta_debito_id_fkey'
            columns: ['debito_id']
            isOneToOne: false
            referencedRelation: 'Debitos'
            referencedColumns: ['IdParcela']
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
      Guias: {
        Row: {
          created_at: string
          IdGuia: number
        }
        Insert: {
          created_at?: string
          IdGuia: number
        }
        Update: {
          created_at?: string
          IdGuia?: number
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
      ocorrencias_debito: {
        Row: {
          carteira_id: string | null
          created_at: string
          debito_id: number
          descricao: string
          etapa: string
          id: string
          user_id: string | null
        }
        Insert: {
          carteira_id?: string | null
          created_at?: string
          debito_id: number
          descricao: string
          etapa: string
          id?: string
          user_id?: string | null
        }
        Update: {
          carteira_id?: string | null
          created_at?: string
          debito_id?: number
          descricao?: string
          etapa?: string
          id?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: 'ocorrencias_debito_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'ocorrencias_debito_debito_id_fkey'
            columns: ['debito_id']
            isOneToOne: false
            referencedRelation: 'Debitos'
            referencedColumns: ['IdParcela']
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
          id: string
          numero_parcelas: number
          status: string
          updated_at: string
          valor_total: number
        }
        Insert: {
          carteira_id?: string | null
          contribuinte_crc?: number | null
          contribuinte_nome?: string | null
          created_at?: string
          data_contrato?: string
          id?: string
          numero_parcelas?: number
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
          id?: string
          numero_parcelas?: number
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
          texto_completo: string | null
          tipo_id: string | null
          variaveis: Json | null
        }
        Insert: {
          created_at?: string
          header_media_url?: string | null
          header_type?: string | null
          id?: string
          mapeamento_variaveis?: Json | null
          nome_meta: string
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
      mat_view_debitos_agrupados: {
        Row: {
          CgcCpf: string | null
          CodTributo: number | null
          CRC: number | null
          ExercicioLancto: number | null
          has_active_wallet: boolean | null
          has_available: boolean | null
          has_dt_saida_null: boolean | null
          has_principal: boolean | null
          IdDevedor: number | null
          IdGuia: number | null
          IdOrigem: number | null
          ImovelBairro: string | null
          ImovelCep: string | null
          ImovelEndereco: string | null
          ImovelLoteamento: string | null
          ImovelLotes: string | null
          ImovelQuadra: string | null
          Inscricao: string | null
          Matricula: string | null
          Nome: string | null
          num_parcelas: number | null
          tributo_abreviacao: string | null
          tributo_descricao: string | null
          vlr_correcao: number | null
          vlr_honorarios: number | null
          vlr_juros: number | null
          vlr_multa: number | null
          vlr_original: number | null
          vlr_total: number | null
          vlr_total_guia: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'Debitos_IdGuia_fkey'
            columns: ['IdGuia']
            isOneToOne: false
            referencedRelation: 'Guias'
            referencedColumns: ['IdGuia']
          },
          {
            foreignKeyName: 'Debitos_imoveis_CodTributo_fkey'
            columns: ['CodTributo']
            isOneToOne: false
            referencedRelation: 'Tributos'
            referencedColumns: ['IdTributo']
          },
          {
            foreignKeyName: 'Debitos_imoveis_IdOrigem_fkey'
            columns: ['IdOrigem']
            isOneToOne: false
            referencedRelation: 'Fisicos'
            referencedColumns: ['IdFisico']
          },
        ]
      }
      view_debitos_agrupados: {
        Row: {
          carteira_id: string | null
          CgcCpf: string | null
          CodTributo: number | null
          CRC: number | null
          ExercicioLancto: number | null
          has_active_wallet: boolean | null
          has_available: boolean | null
          has_dt_saida_null: boolean | null
          has_principal: boolean | null
          IdDevedor: number | null
          IdGuia: number | null
          IdOrigem: number | null
          ImovelBairro: string | null
          ImovelCep: string | null
          ImovelEndereco: string | null
          ImovelLoteamento: string | null
          ImovelLotes: string | null
          ImovelQuadra: string | null
          Inscricao: string | null
          Matricula: string | null
          Nome: string | null
          num_parcelas: number | null
          tributo_abreviacao: string | null
          tributo_descricao: string | null
          vlr_correcao: number | null
          vlr_honorarios: number | null
          vlr_juros: number | null
          vlr_multa: number | null
          vlr_original: number | null
          vlr_total: number | null
          vlr_total_guia: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'carteira_debitos_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'Debitos_IdGuia_fkey'
            columns: ['IdGuia']
            isOneToOne: false
            referencedRelation: 'Guias'
            referencedColumns: ['IdGuia']
          },
          {
            foreignKeyName: 'Debitos_imoveis_CodTributo_fkey'
            columns: ['CodTributo']
            isOneToOne: false
            referencedRelation: 'Tributos'
            referencedColumns: ['IdTributo']
          },
          {
            foreignKeyName: 'Debitos_imoveis_IdOrigem_fkey'
            columns: ['IdOrigem']
            isOneToOne: false
            referencedRelation: 'Fisicos'
            referencedColumns: ['IdFisico']
          },
        ]
      }
      view_debitos_consolidado_cadastro: {
        Row: {
          carteira_id: string | null
          IdOrigem: number | null
          vlr_correcao: number | null
          vlr_honorarios: number | null
          vlr_juros: number | null
          vlr_multa: number | null
          vlr_original: number | null
          vlr_total: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'carteira_debitos_carteira_id_fkey'
            columns: ['carteira_id']
            isOneToOne: false
            referencedRelation: 'carteiras'
            referencedColumns: ['id']
          },
          {
            foreignKeyName: 'Debitos_imoveis_IdOrigem_fkey'
            columns: ['IdOrigem']
            isOneToOne: false
            referencedRelation: 'Fisicos'
            referencedColumns: ['IdFisico']
          },
        ]
      }
      view_guias_detalhes: {
        Row: {
          CgcCpf: string | null
          CodTributo: number | null
          CRC: number | null
          ExercicioLancto: number | null
          has_dt_saida_null: boolean | null
          has_principal: boolean | null
          IdDevedor: number | null
          IdGuia: number | null
          IdOrigem: number | null
          Inscricao: string | null
          Nome: string | null
          tributo_abreviacao: string | null
          tributo_descricao: string | null
          vlr_total: number | null
        }
        Relationships: [
          {
            foreignKeyName: 'Debitos_IdGuia_fkey'
            columns: ['IdGuia']
            isOneToOne: false
            referencedRelation: 'Guias'
            referencedColumns: ['IdGuia']
          },
        ]
      }
    }
    Functions: {
      bulk_associate_debitos: {
        Args: { p_carteira_id: string; p_debito_ids: number[] }
        Returns: Json
      }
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
      get_contribuintes_enriquecimento: {
        Args: {
          p_carteira_ids?: string[]
          p_contact_filter?: string
          p_cpf?: string
          p_limit?: number
          p_offset?: number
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
      limpar_dados_importacao: { Args: never; Returns: undefined }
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
      refresh_mat_view_debitos: { Args: never; Returns: undefined }
      reset_debt_data: { Args: never; Returns: undefined }
      reset_user_password_by_admin: {
        Args: { p_new_password: string; p_user_id: string }
        Returns: Json
      }
      show_limit: { Args: never; Returns: number }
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
