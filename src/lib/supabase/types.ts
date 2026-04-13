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
      Debitos_imoveis: {
        Row: {
          CodTributo: number | null
          created_at: string
          ExercicioLancto: number | null
          IdDevedor: number | null
          IdGuia: number
          IdOrigem: number | null
          SetorDevedor: string | null
          SetorOrigem: string | null
          VlrJuros: number | null
          VlrMulta: number | null
          VlrTotalGuia: number | null
        }
        Insert: {
          CodTributo?: number | null
          created_at?: string
          ExercicioLancto?: number | null
          IdDevedor?: number | null
          IdGuia?: number
          IdOrigem?: number | null
          SetorDevedor?: string | null
          SetorOrigem?: string | null
          VlrJuros?: number | null
          VlrMulta?: number | null
          VlrTotalGuia?: number | null
        }
        Update: {
          CodTributo?: number | null
          created_at?: string
          ExercicioLancto?: number | null
          IdDevedor?: number | null
          IdGuia?: number
          IdOrigem?: number | null
          SetorDevedor?: string | null
          SetorOrigem?: string | null
          VlrJuros?: number | null
          VlrMulta?: number | null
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
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      [_ in never]: never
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
// Table: Debitos_imoveis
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

// --- CONSTRAINTS ---
// Table: Contribuintes
//   PRIMARY KEY Contribuintes_pkey: PRIMARY KEY ("CRC")
// Table: Debitos_imoveis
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

// --- WARNING: TABLES WITH RLS ENABLED BUT NO POLICIES ---
// These tables have Row Level Security enabled but NO policies defined.
// This means ALL queries (SELECT, INSERT, UPDATE, DELETE) will return ZERO rows
// for non-superuser roles (including the anon and authenticated roles used by the app).
// You MUST create RLS policies for these tables to allow data access.
//   - Contribuintes
//   - Debitos_imoveis
//   - Fisico_outros
//   - Fisicos
//   - Tributos
