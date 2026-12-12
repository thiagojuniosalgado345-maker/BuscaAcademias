// Gerado diretamente do schema public do Supabase em 12/12/2026.
// Para atualizar: supabase gen types typescript --linked --schema public
export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "17.1"
  }
  public: {
    Tables: {
      academias: {
        Row: {
          aceita_totalpass: boolean | null
          aceita_wellhub: boolean | null
          avaliacao: number | null
          bairro: string | null
          categoria: string | null
          cidade: string
          cnpj: string | null
          created_at: string | null
          detalhes_url: string | null
          endereco: string | null
          estrutura: Json | null
          foto: string | null
          fotos: string[] | null
          horarios: Json | null
          id: number
          instagram: string | null
          latitude: number | null
          logo: string | null
          longitude: number | null
          maps_url: string | null
          modalidades: string[] | null
          nome: string
          numero_avaliacoes: number | null
          origem_dados: string | null
          osm_atualizado_em: string | null
          osm_id: number | null
          osm_type: string | null
          precos: Json | null
          publicado: boolean
          site: string | null
          telefone: string | null
          whatsapp: string | null
        }
        ComputedFields: never
        Insert: {
          aceita_totalpass?: boolean | null
          aceita_wellhub?: boolean | null
          avaliacao?: number | null
          bairro?: string | null
          categoria?: string | null
          cidade: string
          cnpj?: string | null
          created_at?: string | null
          detalhes_url?: string | null
          endereco?: string | null
          estrutura?: Json | null
          foto?: string | null
          fotos?: string[] | null
          horarios?: Json | null
          id?: number
          instagram?: string | null
          latitude?: number | null
          logo?: string | null
          longitude?: number | null
          maps_url?: string | null
          modalidades?: string[] | null
          nome: string
          numero_avaliacoes?: number | null
          origem_dados?: string | null
          osm_atualizado_em?: string | null
          osm_id?: number | null
          osm_type?: string | null
          precos?: Json | null
          publicado?: boolean
          site?: string | null
          telefone?: string | null
          whatsapp?: string | null
        }
        Update: {
          aceita_totalpass?: boolean | null
          aceita_wellhub?: boolean | null
          avaliacao?: number | null
          bairro?: string | null
          categoria?: string | null
          cidade?: string
          cnpj?: string | null
          created_at?: string | null
          detalhes_url?: string | null
          endereco?: string | null
          estrutura?: Json | null
          foto?: string | null
          fotos?: string[] | null
          horarios?: Json | null
          id?: number
          instagram?: string | null
          latitude?: number | null
          logo?: string | null
          longitude?: number | null
          maps_url?: string | null
          modalidades?: string[] | null
          nome?: string
          numero_avaliacoes?: number | null
          origem_dados?: string | null
          osm_atualizado_em?: string | null
          osm_id?: number | null
          osm_type?: string | null
          precos?: Json | null
          publicado?: boolean
          site?: string | null
          telefone?: string | null
          whatsapp?: string | null
        }
        Relationships: []
      }
      academias_candidatas_cnpj: {
        Row: {
          bairro: string | null
          categoria_sugerida: string | null
          cep: string | null
          cidade: string
          cnae_principal: string | null
          cnaes_secundarios: Json | null
          cnpj: string
          consultado_em: string | null
          dados_originais: Json | null
          data_inicio_atividade: string | null
          endereco: string | null
          fonte: string | null
          id: number
          nome_fantasia: string | null
          possui_cnae_secundario: boolean | null
          razao_social: string | null
          situacao_cadastral: string | null
          status_revisao: string
          telefone: string | null
        }
        ComputedFields: never
        Insert: {
          bairro?: string | null
          categoria_sugerida?: string | null
          cep?: string | null
          cidade: string
          cnae_principal?: string | null
          cnaes_secundarios?: Json | null
          cnpj: string
          consultado_em?: string | null
          dados_originais?: Json | null
          data_inicio_atividade?: string | null
          endereco?: string | null
          fonte?: string | null
          id?: number
          nome_fantasia?: string | null
          possui_cnae_secundario?: boolean | null
          razao_social?: string | null
          situacao_cadastral?: string | null
          status_revisao?: string
          telefone?: string | null
        }
        Update: {
          bairro?: string | null
          categoria_sugerida?: string | null
          cep?: string | null
          cidade?: string
          cnae_principal?: string | null
          cnaes_secundarios?: Json | null
          cnpj?: string
          consultado_em?: string | null
          dados_originais?: Json | null
          data_inicio_atividade?: string | null
          endereco?: string | null
          fonte?: string | null
          id?: number
          nome_fantasia?: string | null
          possui_cnae_secundario?: boolean | null
          razao_social?: string | null
          situacao_cadastral?: string | null
          status_revisao?: string
          telefone?: string | null
        }
        Relationships: []
      }
      avaliacoes: {
        Row: {
          academia_id: number
          comentario: string | null
          criado_em: string | null
          id: number
          nota: number
        }
        ComputedFields: never
        Insert: {
          academia_id: number
          comentario?: string | null
          criado_em?: string | null
          id?: number
          nota: number
        }
        Update: {
          academia_id?: number
          comentario?: string | null
          criado_em?: string | null
          id?: number
          nota?: number
        }
        Relationships: [
          {
            foreignKeyName: "avaliacoes_academia_id_fkey"
            columns: ["academia_id"]
            isOneToOne: false
            referencedRelation: "academias"
            referencedColumns: ["id"]
          },
        ]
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

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {},
  },
} as const
