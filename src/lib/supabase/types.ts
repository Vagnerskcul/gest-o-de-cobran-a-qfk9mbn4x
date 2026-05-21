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
            referencedColumns: ['IdGuia']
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
            referencedColumns: ['IdGuia']
          },
        ]
      }
      carteira_debitos: {
        Row: {
          carteira_id: string
          debito_id: number
        }
        Insert: {
          carteira_id: string
          debito_id: number
        }
        Update: {
          carteira_id?: string
          debito_id?: number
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
            foreignKeyName: 'carteira_debitos_debito_id_fkey'
            columns: ['debito_id']
            isOneToOne: false
            referencedRelation: 'Debitos'
            referencedColumns: ['IdGuia']
          },
        ]
      }
      carteiras: {
        Row: {
          created_at: string
          id: string
          nome: string
          responsavel: string | null
          status: string
          user_id: string | null
        }
        Insert: {
          created_at?: string
          id?: string
          nome: string
          responsavel?: string | null
          status?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          nome?: string
          responsavel?: string | null
          status?: string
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
          contribuinte_crc: number
          created_at: string
          id: string
          principal: boolean | null
          tipo: string
          valor: string
        }
        Insert: {
          contribuinte_crc: number
          created_at?: string
          id?: string
          principal?: boolean | null
          tipo: string
          valor: string
        }
        Update: {
          contribuinte_crc?: number
          created_at?: string
          id?: string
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
          ExercicioLancto: number | null
          IdDevedor: number | null
          IdGuia: number
          IdOrigem: number | null
          in_active_wallet: boolean | null
          SetorDevedor: string | null
          SetorOrigem: string | null
          status: string | null
          VlrCorrecao: number | null
          VlrHonorarios: number | null
          VlrJuros: number | null
          VlrMulta: number | null
          VlrOriginal: number | null
          VlrTotalGuia: number | null
        }
        Insert: {
          CodTributo?: number | null
          created_at?: string
          ExercicioLancto?: number | null
          IdDevedor?: number | null
          IdGuia?: number
          IdOrigem?: number | null
          in_active_wallet?: boolean | null
          SetorDevedor?: string | null
          SetorOrigem?: string | null
          status?: string | null
          VlrCorrecao?: number | null
          VlrHonorarios?: number | null
          VlrJuros?: number | null
          VlrMulta?: number | null
          VlrOriginal?: number | null
          VlrTotalGuia?: number | null
        }
        Update: {
          CodTributo?: number | null
          created_at?: string
          ExercicioLancto?: number | null
          IdDevedor?: number | null
          IdGuia?: number
          IdOrigem?: number | null
          in_active_wallet?: boolean | null
          SetorDevedor?: string | null
          SetorOrigem?: string | null
          status?: string | null
          VlrCorrecao?: number | null
          VlrHonorarios?: number | null
          VlrJuros?: number | null
          VlrMulta?: number | null
          VlrOriginal?: number | null
          VlrTotalGuia?: number | null
        }
        Relationships: [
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
      disparos_meta: {
        Row: {
          acao_id: string | null
          contribuinte_crc: number | null
          created_at: string
          debito_id: number | null
          id: string
          mensagem_erro: string | null
          payload_enviado: Json | null
          status: string
          telefone_destino: string | null
        }
        Insert: {
          acao_id?: string | null
          contribuinte_crc?: number | null
          created_at?: string
          debito_id?: number | null
          id?: string
          mensagem_erro?: string | null
          payload_enviado?: Json | null
          status?: string
          telefone_destino?: string | null
        }
        Update: {
          acao_id?: string | null
          contribuinte_crc?: number | null
          created_at?: string
          debito_id?: number | null
          id?: string
          mensagem_erro?: string | null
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
            referencedColumns: ['IdGuia']
          },
        ]
      }
      email_templates: {
        Row: {
          assunto: string
          cabecalho_url: string | null
          corpo: string
          created_at: string
          id: string
          nome: string
          rodape_assinatura: string | null
          tem_anexo: boolean | null
        }
        Insert: {
          assunto: string
          cabecalho_url?: string | null
          corpo: string
          created_at?: string
          id?: string
          nome: string
          rodape_assinatura?: string | null
          tem_anexo?: boolean | null
        }
        Update: {
          assunto?: string
          cabecalho_url?: string | null
          corpo?: string
          created_at?: string
          id?: string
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
            referencedColumns: ['IdGuia']
          },
        ]
      }
      perfis: {
        Row: {
          cpf: string | null
          created_at: string
          email: string | null
          id: string
          nome: string
          role: string
        }
        Insert: {
          cpf?: string | null
          created_at?: string
          email?: string | null
          id: string
          nome: string
          role?: string
        }
        Update: {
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
          created_at: string
          id: string
          status: string
          updated_at: string
          user_id: string | null
        }
        Insert: {
          carteira_id?: string | null
          created_at?: string
          id?: string
          status?: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          carteira_id?: string | null
          created_at?: string
          id?: string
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
      sms_templates: {
        Row: {
          created_at: string
          id: string
          nome: string
          texto: string
        }
        Insert: {
          created_at?: string
          id?: string
          nome: string
          texto: string
        }
        Update: {
          created_at?: string
          id?: string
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
          id: string
          nome_meta: string
          texto_completo: string | null
          tipo_id: string | null
          variaveis: Json | null
        }
        Insert: {
          created_at?: string
          id?: string
          nome_meta: string
          texto_completo?: string | null
          tipo_id?: string | null
          variaveis?: Json | null
        }
        Update: {
          created_at?: string
          id?: string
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
      [_ in never]: never
    }
    Functions: {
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

// ====== DATABASE EXTENDED CONTEXT (auto-generated) ======
// This section contains actual PostgreSQL column types, constraints, RLS policies,
// functions, triggers, indexes and materialized views not present in the type definitions above.
// IMPORTANT: The TypeScript types above map UUID, TEXT, VARCHAR all to "string".
// Use the COLUMN TYPES section below to know the real PostgreSQL type for each column.
// Always use the correct PostgreSQL type when writing SQL migrations.

// --- COLUMN TYPES (actual PostgreSQL types) ---
// Use this to know the real database type when writing migrations.
// "string" in TypeScript types above may be uuid, text, varchar, timestamptz, etc.
// Table: Contribuintes
//   CRC: bigint (not null)
//   Nome: character varying (nullable)
//   TpPessoa: text (nullable)
//   CgcCpf: character varying (nullable)
//   Email: character varying (nullable)
//   Telefones: character varying (nullable)
//   created_at: timestamp with time zone (not null, default: now())
// Table: Debitos
//   IdGuia: bigint (not null)
//   SetorOrigem: character varying (nullable)
//   IdOrigem: bigint (nullable)
//   CodTributo: bigint (nullable)
//   ExercicioLancto: bigint (nullable)
//   SetorDevedor: character varying (nullable)
//   IdDevedor: bigint (nullable)
//   VlrJuros: real (nullable)
//   VlrMulta: real (nullable)
//   VlrTotalGuia: real (nullable)
//   created_at: timestamp with time zone (not null, default: now())
//   in_active_wallet: boolean (nullable, default: false)
//   VlrOriginal: real (nullable)
//   VlrCorrecao: real (nullable, default: 0)
//   VlrHonorarios: real (nullable, default: 0)
//   status: text (nullable, default: 'Aberto'::text)
// Table: Fisico_outros
//   IdFisicoOutro: bigint (not null)
//   IdFisico: bigint (nullable)
//   Crc: bigint (nullable)
//   Identificacao: character varying (not null)
//   DtEntrada: date (nullable)
//   DtSaida: date (nullable)
//   EhPrincipal: text (nullable)
//   created_at: timestamp with time zone (not null, default: now())
// Table: Fisicos
//   IdFisico: bigint (not null)
//   SituacaoFisico: character varying (nullable)
//   Inscricao: character varying (nullable)
//   ImovelEndereco: character varying (nullable)
//   ImovelCep: character varying (nullable)
//   ImovelBairro: character varying (nullable)
//   ImovelLoteamento: character varying (nullable)
//   IdLoteamento: character varying (nullable)
//   ImovelQuadra: character varying (nullable)
//   ImovelLotes: character varying (nullable)
//   AreaTerreno: double precision (nullable)
//   AreaEdificada: double precision (nullable)
//   TpConstrucao: character varying (nullable)
//   Matricula: character varying (nullable)
//   CodZona: character varying (nullable)
//   created_at: timestamp with time zone (not null, default: now())
// Table: Tributos
//   IdTributo: bigint (not null)
//   Abreviacao: text (nullable)
//   Descricao: text (nullable)
//   created_at: timestamp with time zone (not null, default: now())
// Table: acao_debitos
//   acao_id: uuid (not null)
//   debito_id: bigint (not null)
// Table: acoes_carteira
//   id: uuid (not null, default: gen_random_uuid())
//   carteira_id: uuid (nullable)
//   tipo_acao: text (not null)
//   status: text (not null, default: 'Agendada'::text)
//   data_agendada: timestamp with time zone (nullable)
//   created_at: timestamp with time zone (not null, default: now())
//   template_id: uuid (nullable)
// Table: baixas_debitos
//   id: uuid (not null, default: gen_random_uuid())
//   debito_id: bigint (not null)
//   valor_pago: real (not null)
//   created_at: timestamp with time zone (not null, default: now())
//   numero_parcela: integer (nullable)
//   data_pagamento: date (nullable)
// Table: carteira_debitos
//   carteira_id: uuid (not null)
//   debito_id: bigint (not null)
// Table: carteiras
//   id: uuid (not null, default: gen_random_uuid())
//   nome: text (not null)
//   responsavel: text (nullable)
//   status: text (not null, default: 'Ativa'::text)
//   created_at: timestamp with time zone (not null, default: now())
//   user_id: uuid (nullable)
// Table: configuracoes_sms
//   id: uuid (not null, default: gen_random_uuid())
//   provedor: text (not null, default: ''::text)
//   token: text (not null, default: ''::text)
//   numero_origem: text (not null, default: ''::text)
//   created_at: timestamp with time zone (not null, default: now())
//   updated_at: timestamp with time zone (not null, default: now())
// Table: configuracoes_smtp
//   id: uuid (not null, default: gen_random_uuid())
//   host: text (not null, default: ''::text)
//   port: integer (not null, default: 587)
//   secure: boolean (not null, default: true)
//   user_email: text (not null, default: ''::text)
//   password: text (not null, default: ''::text)
//   from_name: text (not null, default: ''::text)
//   from_email: text (not null, default: ''::text)
//   created_at: timestamp with time zone (not null, default: now())
//   updated_at: timestamp with time zone (not null, default: now())
// Table: contatos
//   id: uuid (not null, default: gen_random_uuid())
//   contribuinte_crc: bigint (not null)
//   tipo: text (not null)
//   valor: text (not null)
//   principal: boolean (nullable, default: false)
//   created_at: timestamp with time zone (not null, default: now())
// Table: disparos_meta
//   id: uuid (not null, default: gen_random_uuid())
//   acao_id: uuid (nullable)
//   debito_id: bigint (nullable)
//   contribuinte_crc: bigint (nullable)
//   telefone_destino: text (nullable)
//   status: text (not null, default: 'Processando'::text)
//   mensagem_erro: text (nullable)
//   payload_enviado: jsonb (nullable)
//   created_at: timestamp with time zone (not null, default: now())
// Table: email_templates
//   id: uuid (not null, default: gen_random_uuid())
//   nome: text (not null)
//   assunto: text (not null)
//   corpo: text (not null)
//   cabecalho_url: text (nullable)
//   rodape_assinatura: text (nullable)
//   tem_anexo: boolean (nullable, default: false)
//   created_at: timestamp with time zone (not null, default: now())
// Table: historico_importacoes
//   id: uuid (not null, default: gen_random_uuid())
//   nome_arquivo: text (not null)
//   tipo_operacao: text (not null)
//   data_importacao: timestamp with time zone (not null, default: now())
//   quantidade_registros: integer (not null, default: 0)
//   status_processamento: text (not null)
//   user_id: uuid (nullable)
// Table: logs_higienizacao
//   id: uuid (not null, default: gen_random_uuid())
//   contribuinte_crc: bigint (nullable)
//   acao: text (not null)
//   detalhes: jsonb (nullable)
//   user_id: uuid (nullable)
//   created_at: timestamp with time zone (not null, default: now())
// Table: ocorrencias_debito
//   id: uuid (not null, default: gen_random_uuid())
//   debito_id: bigint (not null)
//   carteira_id: uuid (nullable)
//   etapa: text (not null)
//   descricao: text (not null)
//   user_id: uuid (nullable)
//   created_at: timestamp with time zone (not null, default: now())
// Table: perfis
//   id: uuid (not null)
//   nome: text (not null)
//   cpf: text (nullable)
//   email: text (nullable)
//   role: text (not null, default: 'Operador'::text)
//   created_at: timestamp with time zone (not null, default: now())
// Table: processos_enriquecimento
//   id: uuid (not null, default: gen_random_uuid())
//   carteira_id: uuid (nullable)
//   status: text (not null, default: 'Aguardando Importação'::text)
//   user_id: uuid (nullable)
//   created_at: timestamp with time zone (not null, default: now())
//   updated_at: timestamp with time zone (not null, default: now())
// Table: sms_templates
//   id: uuid (not null, default: gen_random_uuid())
//   nome: text (not null)
//   texto: text (not null)
//   created_at: timestamp with time zone (not null, default: now())
// Table: tipos_mensagem
//   id: uuid (not null, default: gen_random_uuid())
//   nome: text (not null)
//   created_at: timestamp with time zone (not null, default: now())
// Table: whatsapp_templates
//   id: uuid (not null, default: gen_random_uuid())
//   nome_meta: text (not null)
//   variaveis: jsonb (nullable, default: '[]'::jsonb)
//   tipo_id: uuid (nullable)
//   created_at: timestamp with time zone (not null, default: now())
//   texto_completo: text (nullable)

// --- CONSTRAINTS ---
// Table: Contribuintes
//   PRIMARY KEY Contribuintes_pkey: PRIMARY KEY ("CRC")
// Table: Debitos
//   FOREIGN KEY Debitos_imoveis_CodTributo_fkey: FOREIGN KEY ("CodTributo") REFERENCES "Tributos"("IdTributo")
//   FOREIGN KEY Debitos_imoveis_IdOrigem_fkey: FOREIGN KEY ("IdOrigem") REFERENCES "Fisicos"("IdFisico")
//   PRIMARY KEY Debitos_imoveis_pkey: PRIMARY KEY ("IdGuia")
// Table: Fisico_outros
//   FOREIGN KEY Fisico_outros_Crc_fkey: FOREIGN KEY ("Crc") REFERENCES "Contribuintes"("CRC")
//   FOREIGN KEY Fisico_outros_IdFisico_fkey: FOREIGN KEY ("IdFisico") REFERENCES "Fisicos"("IdFisico")
//   PRIMARY KEY Fisico_outros_pkey: PRIMARY KEY ("IdFisicoOutro")
// Table: Fisicos
//   PRIMARY KEY Fisico_pkey: PRIMARY KEY ("IdFisico")
// Table: Tributos
//   PRIMARY KEY Tributos_pkey: PRIMARY KEY ("IdTributo")
// Table: acao_debitos
//   FOREIGN KEY acao_debitos_acao_id_fkey: FOREIGN KEY (acao_id) REFERENCES acoes_carteira(id) ON DELETE CASCADE
//   FOREIGN KEY acao_debitos_debito_id_fkey: FOREIGN KEY (debito_id) REFERENCES "Debitos"("IdGuia") ON DELETE CASCADE
//   PRIMARY KEY acao_debitos_pkey: PRIMARY KEY (acao_id, debito_id)
// Table: acoes_carteira
//   FOREIGN KEY acoes_carteira_carteira_id_fkey: FOREIGN KEY (carteira_id) REFERENCES carteiras(id) ON DELETE CASCADE
//   PRIMARY KEY acoes_carteira_pkey: PRIMARY KEY (id)
// Table: baixas_debitos
//   PRIMARY KEY baixas_debitos_pkey: PRIMARY KEY (id)
//   FOREIGN KEY fk_baixas_debitos_debito: FOREIGN KEY (debito_id) REFERENCES "Debitos"("IdGuia") ON DELETE CASCADE
// Table: carteira_debitos
//   FOREIGN KEY carteira_debitos_carteira_id_fkey: FOREIGN KEY (carteira_id) REFERENCES carteiras(id) ON DELETE CASCADE
//   FOREIGN KEY carteira_debitos_debito_id_fkey: FOREIGN KEY (debito_id) REFERENCES "Debitos"("IdGuia") ON DELETE CASCADE
//   PRIMARY KEY carteira_debitos_pkey: PRIMARY KEY (carteira_id, debito_id)
// Table: carteiras
//   PRIMARY KEY carteiras_pkey: PRIMARY KEY (id)
//   FOREIGN KEY carteiras_user_id_fkey: FOREIGN KEY (user_id) REFERENCES auth.users(id)
// Table: configuracoes_sms
//   PRIMARY KEY configuracoes_sms_pkey: PRIMARY KEY (id)
// Table: configuracoes_smtp
//   PRIMARY KEY configuracoes_smtp_pkey: PRIMARY KEY (id)
// Table: contatos
//   FOREIGN KEY contatos_contribuinte_crc_fkey: FOREIGN KEY (contribuinte_crc) REFERENCES "Contribuintes"("CRC") ON DELETE CASCADE
//   PRIMARY KEY contatos_pkey: PRIMARY KEY (id)
// Table: disparos_meta
//   FOREIGN KEY disparos_meta_acao_id_fkey: FOREIGN KEY (acao_id) REFERENCES acoes_carteira(id) ON DELETE CASCADE
//   FOREIGN KEY disparos_meta_contribuinte_crc_fkey: FOREIGN KEY (contribuinte_crc) REFERENCES "Contribuintes"("CRC") ON DELETE CASCADE
//   FOREIGN KEY disparos_meta_debito_id_fkey: FOREIGN KEY (debito_id) REFERENCES "Debitos"("IdGuia") ON DELETE CASCADE
//   PRIMARY KEY disparos_meta_pkey: PRIMARY KEY (id)
// Table: email_templates
//   PRIMARY KEY email_templates_pkey: PRIMARY KEY (id)
// Table: historico_importacoes
//   PRIMARY KEY historico_importacoes_pkey: PRIMARY KEY (id)
//   FOREIGN KEY historico_importacoes_user_id_fkey: FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL
// Table: logs_higienizacao
//   FOREIGN KEY logs_higienizacao_contribuinte_crc_fkey: FOREIGN KEY (contribuinte_crc) REFERENCES "Contribuintes"("CRC") ON DELETE CASCADE
//   PRIMARY KEY logs_higienizacao_pkey: PRIMARY KEY (id)
//   FOREIGN KEY logs_higienizacao_user_id_fkey: FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL
// Table: ocorrencias_debito
//   FOREIGN KEY ocorrencias_debito_carteira_id_fkey: FOREIGN KEY (carteira_id) REFERENCES carteiras(id) ON DELETE CASCADE
//   FOREIGN KEY ocorrencias_debito_debito_id_fkey: FOREIGN KEY (debito_id) REFERENCES "Debitos"("IdGuia") ON DELETE CASCADE
//   PRIMARY KEY ocorrencias_debito_pkey: PRIMARY KEY (id)
//   FOREIGN KEY ocorrencias_debito_user_id_fkey: FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL
// Table: perfis
//   FOREIGN KEY perfis_id_fkey: FOREIGN KEY (id) REFERENCES auth.users(id) ON DELETE CASCADE
//   PRIMARY KEY perfis_pkey: PRIMARY KEY (id)
// Table: processos_enriquecimento
//   FOREIGN KEY processos_enriquecimento_carteira_id_fkey: FOREIGN KEY (carteira_id) REFERENCES carteiras(id) ON DELETE CASCADE
//   PRIMARY KEY processos_enriquecimento_pkey: PRIMARY KEY (id)
//   FOREIGN KEY processos_enriquecimento_user_id_fkey: FOREIGN KEY (user_id) REFERENCES auth.users(id) ON DELETE SET NULL
// Table: sms_templates
//   PRIMARY KEY sms_templates_pkey: PRIMARY KEY (id)
// Table: tipos_mensagem
//   PRIMARY KEY tipos_mensagem_pkey: PRIMARY KEY (id)
// Table: whatsapp_templates
//   PRIMARY KEY whatsapp_templates_pkey: PRIMARY KEY (id)
//   FOREIGN KEY whatsapp_templates_tipo_id_fkey: FOREIGN KEY (tipo_id) REFERENCES tipos_mensagem(id) ON DELETE SET NULL

// --- ROW LEVEL SECURITY POLICIES ---
// Table: Contribuintes
//   Policy "authenticated_all_Contribuintes" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
//   Policy "authenticated_all_contribuintes" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
//   Policy "authenticated_select_contribuintes" (SELECT, PERMISSIVE) roles={authenticated}
//     USING: true
// Table: Debitos
//   Policy "authenticated_all_Debitos" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
//   Policy "authenticated_all_debitos" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: Fisico_outros
//   Policy "authenticated_all_Fisico_outros" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
//   Policy "authenticated_all_fisico_outros" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
//   Policy "authenticated_select_fisico_outros" (SELECT, PERMISSIVE) roles={authenticated}
//     USING: true
// Table: Fisicos
//   Policy "authenticated_all_Fisicos" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
//   Policy "authenticated_all_fisicos" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
//   Policy "authenticated_select_fisicos" (SELECT, PERMISSIVE) roles={authenticated}
//     USING: true
// Table: Tributos
//   Policy "authenticated_all_Tributos" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
//   Policy "authenticated_select_tributos" (SELECT, PERMISSIVE) roles={authenticated}
//     USING: true
// Table: acao_debitos
//   Policy "authenticated_all_acao_debitos" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: acoes_carteira
//   Policy "authenticated_all_acoes_carteira" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: baixas_debitos
//   Policy "authenticated_all_baixas_debitos" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: carteira_debitos
//   Policy "authenticated_all_carteira_debitos" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: carteiras
//   Policy "gestor_all_carteiras" (ALL, PERMISSIVE) roles={authenticated}
//     USING: ((EXISTS ( SELECT 1    FROM perfis   WHERE ((perfis.id = auth.uid()) AND (perfis.role = 'Gestor'::text)))) OR (user_id = auth.uid()) OR (user_id IS NULL))
//     WITH CHECK: ((EXISTS ( SELECT 1    FROM perfis   WHERE ((perfis.id = auth.uid()) AND (perfis.role = 'Gestor'::text)))) OR (user_id = auth.uid()) OR (user_id IS NULL))
// Table: configuracoes_sms
//   Policy "authenticated_all_configuracoes_sms" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: configuracoes_smtp
//   Policy "authenticated_all_configuracoes_smtp" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: contatos
//   Policy "authenticated_all_contatos" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: disparos_meta
//   Policy "authenticated_all_disparos_meta" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: email_templates
//   Policy "authenticated_all_email_templates" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: historico_importacoes
//   Policy "authenticated_delete_historico_importacoes" (DELETE, PERMISSIVE) roles={authenticated}
//     USING: ((user_id = auth.uid()) OR (user_id IS NULL))
//   Policy "authenticated_insert_historico_importacoes" (INSERT, PERMISSIVE) roles={authenticated}
//     WITH CHECK: ((user_id = auth.uid()) OR (user_id IS NULL))
//   Policy "authenticated_select_historico_importacoes" (SELECT, PERMISSIVE) roles={authenticated}
//     USING: true
//   Policy "authenticated_update_historico_importacoes" (UPDATE, PERMISSIVE) roles={authenticated}
//     USING: ((user_id = auth.uid()) OR (user_id IS NULL))
//     WITH CHECK: ((user_id = auth.uid()) OR (user_id IS NULL))
// Table: logs_higienizacao
//   Policy "authenticated_delete_logs_higienizacao" (DELETE, PERMISSIVE) roles={authenticated}
//     USING: ((user_id = auth.uid()) OR (user_id IS NULL))
//   Policy "authenticated_insert_logs_higienizacao" (INSERT, PERMISSIVE) roles={authenticated}
//     WITH CHECK: ((user_id = auth.uid()) OR (user_id IS NULL))
//   Policy "authenticated_select_logs_higienizacao" (SELECT, PERMISSIVE) roles={authenticated}
//     USING: true
//   Policy "authenticated_update_logs_higienizacao" (UPDATE, PERMISSIVE) roles={authenticated}
//     USING: ((user_id = auth.uid()) OR (user_id IS NULL))
//     WITH CHECK: ((user_id = auth.uid()) OR (user_id IS NULL))
// Table: ocorrencias_debito
//   Policy "authenticated_delete_ocorrencias_debito" (DELETE, PERMISSIVE) roles={authenticated}
//     USING: ((user_id = auth.uid()) OR (user_id IS NULL))
//   Policy "authenticated_insert_ocorrencias_debito" (INSERT, PERMISSIVE) roles={authenticated}
//     WITH CHECK: ((user_id = auth.uid()) OR (user_id IS NULL))
//   Policy "authenticated_select_ocorrencias_debito" (SELECT, PERMISSIVE) roles={authenticated}
//     USING: true
//   Policy "authenticated_update_ocorrencias_debito" (UPDATE, PERMISSIVE) roles={authenticated}
//     USING: ((user_id = auth.uid()) OR (user_id IS NULL))
//     WITH CHECK: ((user_id = auth.uid()) OR (user_id IS NULL))
// Table: perfis
//   Policy "authenticated_all_perfis" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: processos_enriquecimento
//   Policy "authenticated_delete_processos_enriquecimento" (DELETE, PERMISSIVE) roles={authenticated}
//     USING: ((user_id = auth.uid()) OR (user_id IS NULL))
//   Policy "authenticated_insert_processos_enriquecimento" (INSERT, PERMISSIVE) roles={authenticated}
//     WITH CHECK: ((user_id = auth.uid()) OR (user_id IS NULL))
//   Policy "authenticated_select_processos_enriquecimento" (SELECT, PERMISSIVE) roles={authenticated}
//     USING: true
//   Policy "authenticated_update_processos_enriquecimento" (UPDATE, PERMISSIVE) roles={authenticated}
//     USING: ((user_id = auth.uid()) OR (user_id IS NULL))
//     WITH CHECK: ((user_id = auth.uid()) OR (user_id IS NULL))
// Table: sms_templates
//   Policy "authenticated_all_sms_templates" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: tipos_mensagem
//   Policy "authenticated_all_tipos_mensagem" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true
// Table: whatsapp_templates
//   Policy "authenticated_all_whatsapp_templates" (ALL, PERMISSIVE) roles={authenticated}
//     USING: true
//     WITH CHECK: true

// --- DATABASE FUNCTIONS ---
// FUNCTION create_user_by_admin(text, text, text, text, text)
//   CREATE OR REPLACE FUNCTION public.create_user_by_admin(p_email text, p_password text, p_nome text, p_cpf text, p_role text)
//    RETURNS jsonb
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//   AS $function$
//   DECLARE
//     new_user_id UUID;
//   BEGIN
//     IF EXISTS (SELECT 1 FROM auth.users WHERE email = p_email) THEN
//       RETURN jsonb_build_object('success', false, 'error', 'Usuário já existe');
//     END IF;
//
//     new_user_id := gen_random_uuid();
//
//     INSERT INTO auth.users (
//       id, instance_id, email, encrypted_password, email_confirmed_at,
//       created_at, updated_at, raw_app_meta_data, raw_user_meta_data,
//       is_super_admin, role, aud,
//       confirmation_token, recovery_token, email_change_token_new,
//       email_change, email_change_token_current,
//       phone, phone_change, phone_change_token, reauthentication_token
//     ) VALUES (
//       new_user_id,
//       '00000000-0000-0000-0000-000000000000',
//       p_email,
//       crypt(p_password, gen_salt('bf')),
//       NOW(), NOW(), NOW(),
//       '{"provider": "email", "providers": ["email"]}',
//       jsonb_build_object('name', p_nome),
//       false, 'authenticated', 'authenticated',
//       '', '', '', '', '',
//       NULL,
//       '', '', ''
//     );
//
//     INSERT INTO public.perfis (id, nome, email, cpf, role)
//     VALUES (new_user_id, p_nome, p_email, p_cpf, p_role);
//
//     RETURN jsonb_build_object('success', true, 'id', new_user_id);
//   EXCEPTION WHEN OTHERS THEN
//     RETURN jsonb_build_object('success', false, 'error', SQLERRM);
//   END;
//   $function$
//
// FUNCTION delete_user_by_admin(uuid)
//   CREATE OR REPLACE FUNCTION public.delete_user_by_admin(p_user_id uuid)
//    RETURNS void
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//   AS $function$
//   BEGIN
//     DELETE FROM auth.users WHERE id = p_user_id;
//   END;
//   $function$
//
// FUNCTION get_advanced_reports(date, date, uuid)
//   CREATE OR REPLACE FUNCTION public.get_advanced_reports(p_start_date date DEFAULT NULL::date, p_end_date date DEFAULT NULL::date, p_carteira_id uuid DEFAULT NULL::uuid)
//    RETURNS jsonb
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//   AS $function$
//   DECLARE
//       res_tempo_medio numeric;
//       res_indice_vista numeric;
//       total_quitados int;
//       total_quitados_vista int;
//   BEGIN
//       -- Calculate Average Time to Quitação (in days)
//       SELECT COALESCE(AVG(
//           EXTRACT(EPOCH FROM (final_baixa.dt_pagamento - d.created_at))/(3600*24)
//       ), 0) INTO res_tempo_medio
//       FROM public."Debitos" d
//       JOIN (
//           SELECT debito_id, MAX(COALESCE(data_pagamento, CAST(created_at AS date))) as dt_pagamento
//           FROM public.baixas_debitos
//           GROUP BY debito_id
//       ) final_baixa ON d."IdGuia" = final_baixa.debito_id
//       LEFT JOIN public.carteira_debitos cd ON d."IdGuia" = cd.debito_id
//       WHERE d.status IN ('Quitado (À Vista)', 'Quitado (pago parcelado)', 'Quitado à vista', 'Quitado parcelado', 'Quitado')
//         AND (p_carteira_id IS NULL OR cd.carteira_id = p_carteira_id)
//         AND (p_start_date IS NULL OR CAST(d.created_at AS date) >= p_start_date)
//         AND (p_end_date IS NULL OR CAST(d.created_at AS date) <= p_end_date);
//
//       -- Calculate total quitados
//       SELECT COUNT(DISTINCT d."IdGuia") INTO total_quitados
//       FROM public."Debitos" d
//       LEFT JOIN public.carteira_debitos cd ON d."IdGuia" = cd.debito_id
//       WHERE d.status IN ('Quitado (À Vista)', 'Quitado (pago parcelado)', 'Quitado à vista', 'Quitado parcelado', 'Quitado')
//         AND (p_carteira_id IS NULL OR cd.carteira_id = p_carteira_id)
//         AND (p_start_date IS NULL OR CAST(d.created_at AS date) >= p_start_date)
//         AND (p_end_date IS NULL OR CAST(d.created_at AS date) <= p_end_date);
//
//       -- Calculate total quitados à vista (only 1 distinct date of payment)
//       SELECT COUNT(DISTINCT d."IdGuia") INTO total_quitados_vista
//       FROM public."Debitos" d
//       LEFT JOIN public.carteira_debitos cd ON d."IdGuia" = cd.debito_id
//       JOIN (
//           SELECT debito_id, COUNT(DISTINCT COALESCE(data_pagamento, CAST(created_at AS date))) as q_datas
//           FROM public.baixas_debitos
//           GROUP BY debito_id
//       ) qb ON d."IdGuia" = qb.debito_id
//       WHERE d.status IN ('Quitado (À Vista)', 'Quitado (pago parcelado)', 'Quitado à vista', 'Quitado parcelado', 'Quitado')
//         AND qb.q_datas <= 1
//         AND (p_carteira_id IS NULL OR cd.carteira_id = p_carteira_id)
//         AND (p_start_date IS NULL OR CAST(d.created_at AS date) >= p_start_date)
//         AND (p_end_date IS NULL OR CAST(d.created_at AS date) <= p_end_date);
//
//       IF total_quitados > 0 THEN
//           res_indice_vista := (total_quitados_vista::numeric / total_quitados::numeric) * 100;
//       ELSE
//           res_indice_vista := 0;
//       END IF;
//
//       RETURN jsonb_build_object(
//           'tempo_medio_quitacao_dias', ROUND(res_tempo_medio, 1),
//           'indice_pagamento_vista', ROUND(res_indice_vista, 1),
//           'total_quitados', total_quitados,
//           'total_quitados_vista', total_quitados_vista
//       );
//   END;
//   $function$
//
// FUNCTION get_arrecadacao_reports(date, date, uuid)
//   CREATE OR REPLACE FUNCTION public.get_arrecadacao_reports(p_start_date date DEFAULT NULL::date, p_end_date date DEFAULT NULL::date, p_carteira_id uuid DEFAULT NULL::uuid)
//    RETURNS jsonb
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//   AS $function$
//   DECLARE
//       res_carteiras jsonb;
//       res_usuarios jsonb;
//       res_periodo jsonb;
//   BEGIN
//       SELECT jsonb_agg(row_to_json(t)) INTO res_carteiras
//       FROM (
//           SELECT
//               c.id AS carteira_id,
//               c.nome AS carteira_nome,
//               SUM(bd.valor_pago) AS total_arrecadado
//           FROM public.baixas_debitos bd
//           JOIN public.carteira_debitos cd ON bd.debito_id = cd.debito_id
//           JOIN public.carteiras c ON cd.carteira_id = c.id
//           WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
//             AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
//             AND (p_carteira_id IS NULL OR c.id = p_carteira_id)
//           GROUP BY c.id, c.nome
//           ORDER BY total_arrecadado DESC
//       ) t;
//
//       SELECT jsonb_agg(row_to_json(u)) INTO res_usuarios
//       FROM (
//           SELECT
//               COALESCE(c.responsavel, 'Não Atribuído') AS user_name,
//               SUM(bd.valor_pago) AS total_arrecadado
//           FROM public.baixas_debitos bd
//           JOIN public.carteira_debitos cd ON bd.debito_id = cd.debito_id
//           JOIN public.carteiras c ON cd.carteira_id = c.id
//           WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
//             AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
//             AND (p_carteira_id IS NULL OR c.id = p_carteira_id)
//           GROUP BY COALESCE(c.responsavel, 'Não Atribuído')
//           ORDER BY total_arrecadado DESC
//       ) u;
//
//       SELECT jsonb_agg(row_to_json(p)) INTO res_periodo
//       FROM (
//           SELECT
//               to_char(COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)), 'YYYY-MM') AS periodo,
//               SUM(bd.valor_pago) AS total_arrecadado
//           FROM public.baixas_debitos bd
//           JOIN public.carteira_debitos cd ON bd.debito_id = cd.debito_id
//           WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
//             AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
//             AND (p_carteira_id IS NULL OR cd.carteira_id = p_carteira_id)
//           GROUP BY periodo
//           ORDER BY periodo ASC
//       ) p;
//
//       RETURN jsonb_build_object(
//           'por_carteira', COALESCE(res_carteiras, '[]'::jsonb),
//           'por_usuario', COALESCE(res_usuarios, '[]'::jsonb),
//           'por_periodo', COALESCE(res_periodo, '[]'::jsonb)
//       );
//   END;
//   $function$
//
// FUNCTION get_arrecadacao_reports(date, date)
//   CREATE OR REPLACE FUNCTION public.get_arrecadacao_reports(p_start_date date DEFAULT NULL::date, p_end_date date DEFAULT NULL::date)
//    RETURNS jsonb
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//   AS $function$
//   DECLARE
//       res_carteiras jsonb;
//       res_usuarios jsonb;
//       res_periodo jsonb;
//   BEGIN
//       SELECT jsonb_agg(row_to_json(t)) INTO res_carteiras
//       FROM (
//           SELECT
//               c.id AS carteira_id,
//               c.nome AS carteira_nome,
//               SUM(bd.valor_pago) AS total_arrecadado
//           FROM public.baixas_debitos bd
//           JOIN public.carteira_debitos cd ON bd.debito_id = cd.debito_id
//           JOIN public.carteiras c ON cd.carteira_id = c.id
//           WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
//             AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
//           GROUP BY c.id, c.nome
//           ORDER BY total_arrecadado DESC
//       ) t;
//
//       SELECT jsonb_agg(row_to_json(u)) INTO res_usuarios
//       FROM (
//           SELECT
//               COALESCE(c.responsavel, 'Não Atribuído') AS user_name,
//               SUM(bd.valor_pago) AS total_arrecadado
//           FROM public.baixas_debitos bd
//           JOIN public.carteira_debitos cd ON bd.debito_id = cd.debito_id
//           JOIN public.carteiras c ON cd.carteira_id = c.id
//           WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
//             AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
//           GROUP BY COALESCE(c.responsavel, 'Não Atribuído')
//           ORDER BY total_arrecadado DESC
//       ) u;
//
//       SELECT jsonb_agg(row_to_json(p)) INTO res_periodo
//       FROM (
//           SELECT
//               to_char(COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)), 'YYYY-MM') AS periodo,
//               SUM(bd.valor_pago) AS total_arrecadado
//           FROM public.baixas_debitos bd
//           WHERE (p_start_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) >= p_start_date)
//             AND (p_end_date IS NULL OR COALESCE(bd.data_pagamento, CAST(bd.created_at AS date)) <= p_end_date)
//           GROUP BY periodo
//           ORDER BY periodo ASC
//       ) p;
//
//       RETURN jsonb_build_object(
//           'por_carteira', COALESCE(res_carteiras, '[]'::jsonb),
//           'por_usuario', COALESCE(res_usuarios, '[]'::jsonb),
//           'por_periodo', COALESCE(res_periodo, '[]'::jsonb)
//       );
//   END;
//   $function$
//
// FUNCTION limpar_dados_importacao()
//   CREATE OR REPLACE FUNCTION public.limpar_dados_importacao()
//    RETURNS void
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//   AS $function$
//   BEGIN
//     TRUNCATE TABLE public.baixas_debitos RESTART IDENTITY CASCADE;
//     TRUNCATE TABLE public.ocorrencias_debito RESTART IDENTITY CASCADE;
//   END;
//   $function$
//
// FUNCTION merge_carteiras(uuid[], text, text, text, uuid)
//   CREATE OR REPLACE FUNCTION public.merge_carteiras(wallet_ids uuid[], new_name text, new_responsavel text, new_status text, new_user_id uuid DEFAULT NULL::uuid)
//    RETURNS uuid
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//   AS $function$
//   DECLARE
//     new_wallet_id uuid;
//   BEGIN
//     INSERT INTO public.carteiras (nome, responsavel, status, user_id)
//     VALUES (new_name, new_responsavel, new_status, new_user_id)
//     RETURNING id INTO new_wallet_id;
//
//     INSERT INTO public.carteira_debitos (carteira_id, debito_id)
//     SELECT DISTINCT new_wallet_id, debito_id
//     FROM public.carteira_debitos
//     WHERE carteira_id = ANY(wallet_ids)
//     ON CONFLICT DO NOTHING;
//
//     UPDATE public.acoes_carteira SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
//     UPDATE public.ocorrencias_debito SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
//     UPDATE public.processos_enriquecimento SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
//
//     UPDATE public.carteiras SET status = 'Excluída' WHERE id = ANY(wallet_ids);
//     DELETE FROM public.carteira_debitos WHERE carteira_id = ANY(wallet_ids);
//
//     RETURN new_wallet_id;
//   END;
//   $function$
//
// FUNCTION merge_carteiras(uuid[], text, text, text)
//   CREATE OR REPLACE FUNCTION public.merge_carteiras(wallet_ids uuid[], new_name text, new_responsavel text, new_status text)
//    RETURNS uuid
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//   AS $function$
//   DECLARE
//     new_wallet_id uuid;
//   BEGIN
//     -- Insert new wallet
//     INSERT INTO public.carteiras (nome, responsavel, status)
//     VALUES (new_name, new_responsavel, new_status)
//     RETURNING id INTO new_wallet_id;
//
//     -- Move debits (avoid duplicates)
//     INSERT INTO public.carteira_debitos (carteira_id, debito_id)
//     SELECT DISTINCT new_wallet_id, debito_id
//     FROM public.carteira_debitos
//     WHERE carteira_id = ANY(wallet_ids)
//     ON CONFLICT DO NOTHING;
//
//     -- Move actions and occurrences
//     UPDATE public.acoes_carteira SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
//     UPDATE public.ocorrencias_debito SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
//     UPDATE public.processos_enriquecimento SET carteira_id = new_wallet_id WHERE carteira_id = ANY(wallet_ids);
//
//     -- Mark old wallets as deleted and remove their debits so they return to the available pool
//     UPDATE public.carteiras SET status = 'Excluída' WHERE id = ANY(wallet_ids);
//     DELETE FROM public.carteira_debitos WHERE carteira_id = ANY(wallet_ids);
//
//     RETURN new_wallet_id;
//   END;
//   $function$
//
// FUNCTION process_baixas_batch(jsonb, uuid)
//   CREATE OR REPLACE FUNCTION public.process_baixas_batch(payload jsonb, p_user_id uuid)
//    RETURNS jsonb
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//   AS $function$
//   DECLARE
//       item record;
//       pmt record;
//       v_debito record;
//       v_status text;
//       v_total_pago real;
//       v_total_guia real;
//       st_changes int := 0;
//       pmt_regs int := 0;
//       not_found int := 0;
//       v_parsed_date date;
//       v_existing_pmt boolean;
//   BEGIN
//       FOR item IN SELECT * FROM jsonb_to_recordset(payload) AS x(id_guia bigint, status text, payments jsonb)
//       LOOP
//           SELECT * INTO v_debito FROM public."Debitos" WHERE "IdGuia" = item.id_guia;
//           IF NOT FOUND THEN
//               not_found := not_found + 1;
//               CONTINUE;
//           END IF;
//
//           v_status := item.status;
//           v_total_guia := COALESCE(v_debito."VlrTotalGuia", 0);
//
//           IF item.payments IS NOT NULL AND jsonb_array_length(item.payments) > 0 THEN
//               FOR pmt IN SELECT * FROM jsonb_to_recordset(item.payments) AS p(valor real, parcela int, dt_baixa text)
//               LOOP
//                   IF pmt.parcela IS NOT NULL THEN
//                       SELECT true INTO v_existing_pmt FROM public.baixas_debitos
//                       WHERE debito_id = item.id_guia AND numero_parcela = pmt.parcela
//                       LIMIT 1;
//                   ELSE
//                       SELECT true INTO v_existing_pmt FROM public.baixas_debitos
//                       WHERE debito_id = item.id_guia AND valor_pago = pmt.valor
//                       LIMIT 1;
//                   END IF;
//
//                   IF v_existing_pmt THEN
//                       CONTINUE;
//                   END IF;
//
//                   v_parsed_date := NULL;
//                   IF pmt.dt_baixa IS NOT NULL AND pmt.dt_baixa != '' THEN
//                       BEGIN
//                           v_parsed_date := to_date(split_part(pmt.dt_baixa, ' ', 1), 'DD/MM/YYYY');
//                       EXCEPTION WHEN OTHERS THEN
//                           v_parsed_date := NULL;
//                       END;
//                   END IF;
//
//                   INSERT INTO public.baixas_debitos (debito_id, valor_pago, numero_parcela, data_pagamento)
//                   VALUES (item.id_guia, pmt.valor, pmt.parcela, v_parsed_date);
//
//                   INSERT INTO public.ocorrencias_debito (debito_id, etapa, descricao, user_id, created_at)
//                   VALUES (
//                       item.id_guia,
//                       'Pagamento',
//                       'Pagamento processado no valor de R$ ' || replace(trim(to_char(pmt.valor::numeric, '999999990.00')), '.', ',') || COALESCE(' referente à parcela ' || pmt.parcela::text, ''),
//                       p_user_id,
//                       COALESCE(v_parsed_date::timestamp with time zone, now())
//                   );
//
//                   pmt_regs := pmt_regs + 1;
//               END LOOP;
//
//               SELECT COALESCE(SUM(valor_pago), 0) INTO v_total_pago FROM public.baixas_debitos WHERE debito_id = item.id_guia;
//
//               -- Refined Status Logic
//               IF v_status IS NULL OR v_status = '' THEN
//                   IF v_total_pago >= v_total_guia AND v_total_guia > 0 THEN
//                       v_status := 'Quitado';
//                   ELSIF v_total_pago > 0 THEN
//                       IF v_debito.status = 'Aberto' OR v_debito.status IS NULL THEN
//                           v_status := 'Pagamento Parcial';
//                       ELSE
//                           v_status := v_debito.status;
//                       END IF;
//                   ELSE
//                       v_status := v_debito.status;
//                   END IF;
//               ELSE
//                   IF v_status ILIKE 'quitado%' THEN
//                       v_status := 'Quitado';
//                   ELSIF v_status = 'Pagamento Parcial' THEN
//                       IF v_debito.status != 'Aberto' AND v_debito.status IS NOT NULL THEN
//                           v_status := v_debito.status;
//                       END IF;
//                   END IF;
//               END IF;
//
//               IF v_status IS NOT NULL AND v_status != '' AND (v_debito.status IS NULL OR v_debito.status != v_status) THEN
//                   UPDATE public."Debitos" SET status = v_status WHERE "IdGuia" = item.id_guia;
//
//                   INSERT INTO public.ocorrencias_debito (debito_id, etapa, descricao, user_id)
//                   VALUES (item.id_guia, 'Baixa', 'Status alterado para ' || v_status, p_user_id);
//
//                   st_changes := st_changes + 1;
//               END IF;
//           END IF;
//
//       END LOOP;
//
//       RETURN jsonb_build_object(
//           'status_changes', st_changes,
//           'payments_registered', pmt_regs,
//           'not_found', not_found
//       );
//   END;
//   $function$
//
// FUNCTION update_debito_in_active_wallet()
//   CREATE OR REPLACE FUNCTION public.update_debito_in_active_wallet()
//    RETURNS trigger
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//    SET search_path TO 'pg_catalog', 'public'
//   AS $function$
//   BEGIN
//     IF TG_OP = 'INSERT' THEN
//       IF EXISTS (SELECT 1 FROM public.carteiras WHERE id = NEW.carteira_id AND status != 'Excluída') THEN
//         UPDATE public."Debitos" SET in_active_wallet = true WHERE "IdGuia" = NEW.debito_id;
//       END IF;
//     ELSIF TG_OP = 'DELETE' THEN
//       IF NOT EXISTS (
//         SELECT 1 FROM public.carteira_debitos cd
//         JOIN public.carteiras c ON cd.carteira_id = c.id
//         WHERE cd.debito_id = OLD.debito_id AND c.status != 'Excluída'
//       ) THEN
//         UPDATE public."Debitos" SET in_active_wallet = false WHERE "IdGuia" = OLD.debito_id;
//       END IF;
//     END IF;
//     RETURN NULL;
//   END;
//   $function$
//
// FUNCTION update_debitos_on_carteira_status_change()
//   CREATE OR REPLACE FUNCTION public.update_debitos_on_carteira_status_change()
//    RETURNS trigger
//    LANGUAGE plpgsql
//    SECURITY DEFINER
//    SET search_path TO ''
//   AS $function$
//   BEGIN
//     IF OLD.status != NEW.status THEN
//       IF NEW.status = 'Excluída' THEN
//         UPDATE public."Debitos" d
//         SET in_active_wallet = false
//         FROM public.carteira_debitos cd
//         WHERE cd.debito_id = d."IdGuia" AND cd.carteira_id = NEW.id
//           AND NOT EXISTS (
//             SELECT 1 FROM public.carteira_debitos cd2
//             JOIN public.carteiras c2 ON cd2.carteira_id = c2.id
//             WHERE cd2.debito_id = d."IdGuia" AND c2.status != 'Excluída' AND c2.id != NEW.id
//           );
//       ELSIF OLD.status = 'Excluída' AND NEW.status != 'Excluída' THEN
//         UPDATE public."Debitos" d
//         SET in_active_wallet = true
//         FROM public.carteira_debitos cd
//         WHERE cd.debito_id = d."IdGuia" AND cd.carteira_id = NEW.id;
//       END IF;
//     END IF;
//     RETURN NEW;
//   END;
//   $function$
//

// --- TRIGGERS ---
// Table: carteira_debitos
//   trg_update_debito_in_active_wallet: CREATE TRIGGER trg_update_debito_in_active_wallet AFTER INSERT OR DELETE ON public.carteira_debitos FOR EACH ROW EXECUTE FUNCTION update_debito_in_active_wallet()
// Table: carteiras
//   trg_update_debitos_on_carteira_status_change: CREATE TRIGGER trg_update_debitos_on_carteira_status_change AFTER UPDATE ON public.carteiras FOR EACH ROW EXECUTE FUNCTION update_debitos_on_carteira_status_change()

// --- INDEXES ---
// Table: configuracoes_smtp
//   CREATE UNIQUE INDEX single_smtp_config ON public.configuracoes_smtp USING btree ((1))
// Table: contatos
//   CREATE INDEX idx_contatos_crc ON public.contatos USING btree (contribuinte_crc)
