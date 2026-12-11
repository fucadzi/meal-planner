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
    PostgrestVersion: "14.18"
  }
  public: {
    Tables: {
      ingredient: {
        Row: {
          canonical_id: string | null
          category: string
          created_at: string
          default_role: Database["public"]["Enums"]["ingredient_role"]
          default_unit: string | null
          diet_flags: string[]
          grams_per_unit: number | null
          id: string
          is_staple: boolean
          name: string
          seasonal_months: number[]
        }
        Insert: {
          canonical_id?: string | null
          category: string
          created_at?: string
          default_role: Database["public"]["Enums"]["ingredient_role"]
          default_unit?: string | null
          diet_flags?: string[]
          grams_per_unit?: number | null
          id?: string
          is_staple?: boolean
          name: string
          seasonal_months?: number[]
        }
        Update: {
          canonical_id?: string | null
          category?: string
          created_at?: string
          default_role?: Database["public"]["Enums"]["ingredient_role"]
          default_unit?: string | null
          diet_flags?: string[]
          grams_per_unit?: number | null
          id?: string
          is_staple?: boolean
          name?: string
          seasonal_months?: number[]
        }
        Relationships: [
          {
            foreignKeyName: "ingredient_canonical_id_fkey"
            columns: ["canonical_id"]
            isOneToOne: false
            referencedRelation: "ingredient"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_type: {
        Row: {
          code: string
          name: string
          sort_order: number
          target_carb: number
          target_protein: number
          target_veg: number
          tolerance: number
        }
        Insert: {
          code: string
          name: string
          sort_order: number
          target_carb?: number
          target_protein?: number
          target_veg?: number
          tolerance?: number
        }
        Update: {
          code?: string
          name?: string
          sort_order?: number
          target_carb?: number
          target_protein?: number
          target_veg?: number
          tolerance?: number
        }
        Relationships: []
      }
      menu: {
        Row: {
          created_at: string
          days: number
          filters: Json
          id: string
          meals: string[]
          title: string | null
          user_id: string
        }
        Insert: {
          created_at?: string
          days: number
          filters?: Json
          id?: string
          meals: string[]
          title?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          days?: number
          filters?: Json
          id?: string
          meals?: string[]
          title?: string | null
          user_id?: string
        }
        Relationships: []
      }
      menu_slot: {
        Row: {
          day_index: number
          id: string
          locked: boolean
          meal_type: string
          menu_id: string
        }
        Insert: {
          day_index: number
          id?: string
          locked?: boolean
          meal_type: string
          menu_id: string
        }
        Update: {
          day_index?: number
          id?: string
          locked?: boolean
          meal_type?: string
          menu_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_slot_meal_type_fkey"
            columns: ["meal_type"]
            isOneToOne: false
            referencedRelation: "meal_type"
            referencedColumns: ["code"]
          },
          {
            foreignKeyName: "menu_slot_menu_id_fkey"
            columns: ["menu_id"]
            isOneToOne: false
            referencedRelation: "menu"
            referencedColumns: ["id"]
          },
        ]
      }
      menu_slot_item: {
        Row: {
          id: string
          locked: boolean
          portion_share: number | null
          recipe_id: string
          role: Database["public"]["Enums"]["plate_role"]
          slot_id: string
        }
        Insert: {
          id?: string
          locked?: boolean
          portion_share?: number | null
          recipe_id: string
          role: Database["public"]["Enums"]["plate_role"]
          slot_id: string
        }
        Update: {
          id?: string
          locked?: boolean
          portion_share?: number | null
          recipe_id?: string
          role?: Database["public"]["Enums"]["plate_role"]
          slot_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "menu_slot_item_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipe"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "menu_slot_item_slot_id_fkey"
            columns: ["slot_id"]
            isOneToOne: false
            referencedRelation: "menu_slot"
            referencedColumns: ["id"]
          },
        ]
      }
      recipe: {
        Row: {
          batch_friendly: boolean
          created_at: string
          description: string | null
          diet_flags: string[]
          id: string
          ingredient_ids: string[]
          ingredients: Json
          instructions: Json | null
          main_ingredient_ids: string[]
          meal_types: string[]
          plate_roles: Database["public"]["Enums"]["plate_role"][]
          plate_shares: Json
          season_tags: string[]
          servings: number
          share_source: Database["public"]["Enums"]["share_source"]
          title: string
          updated_at: string
        }
        Insert: {
          batch_friendly?: boolean
          created_at?: string
          description?: string | null
          diet_flags?: string[]
          id?: string
          ingredient_ids?: string[]
          ingredients?: Json
          instructions?: Json | null
          main_ingredient_ids?: string[]
          meal_types?: string[]
          plate_roles?: Database["public"]["Enums"]["plate_role"][]
          plate_shares?: Json
          season_tags?: string[]
          servings?: number
          share_source?: Database["public"]["Enums"]["share_source"]
          title: string
          updated_at?: string
        }
        Update: {
          batch_friendly?: boolean
          created_at?: string
          description?: string | null
          diet_flags?: string[]
          id?: string
          ingredient_ids?: string[]
          ingredients?: Json
          instructions?: Json | null
          main_ingredient_ids?: string[]
          meal_types?: string[]
          plate_roles?: Database["public"]["Enums"]["plate_role"][]
          plate_shares?: Json
          season_tags?: string[]
          servings?: number
          share_source?: Database["public"]["Enums"]["share_source"]
          title?: string
          updated_at?: string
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
      ingredient_role: "veg" | "protein" | "carb" | "fat" | "flavoring"
      plate_role: "veg" | "protein" | "carb"
      share_source: "computed" | "manual"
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
    Enums: {
      ingredient_role: ["veg", "protein", "carb", "fat", "flavoring"],
      plate_role: ["veg", "protein", "carb"],
      share_source: ["computed", "manual"],
    },
  },
} as const
