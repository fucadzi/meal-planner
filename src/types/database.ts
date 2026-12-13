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
  graphql_public: {
    Tables: {
      [_ in never]: never
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      graphql: {
        Args: {
          extensions?: Json
          operationName?: string
          query?: string
          variables?: Json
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
        ComputedFields: never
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
      ingredient_units: {
        Row: {
          ingredient_id: string
          to_base: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          ingredient_id: string
          to_base: number
          unit: string
        }
        Update: {
          ingredient_id?: string
          to_base?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "ingredient_units_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
        ]
      }
      ingredients: {
        Row: {
          base_unit: string
          category: Database["public"]["Enums"]["ingredient_category"]
          id: string
          is_pantry_staple: boolean
          name: string
          package_label: string | null
          package_size: number | null
          shelf_life_days_opened: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          base_unit: string
          category: Database["public"]["Enums"]["ingredient_category"]
          id?: string
          is_pantry_staple?: boolean
          name: string
          package_label?: string | null
          package_size?: number | null
          shelf_life_days_opened?: number | null
          user_id?: string | null
        }
        Update: {
          base_unit?: string
          category?: Database["public"]["Enums"]["ingredient_category"]
          id?: string
          is_pantry_staple?: boolean
          name?: string
          package_label?: string | null
          package_size?: number | null
          shelf_life_days_opened?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      meal_plan_entries: {
        Row: {
          alt_choices: NonNullable<Json>
          day_index: number
          id: string
          locked: boolean
          plan_id: string
          recipe_id: string | null
          servings: number
          skipped: boolean
          slot: Database["public"]["Enums"]["meal_slot"]
        }
        ComputedFields: never
        Insert: {
          alt_choices?: NonNullable<Json>
          day_index: number
          id?: string
          locked?: boolean
          plan_id: string
          recipe_id?: string | null
          servings?: number
          skipped?: boolean
          slot: Database["public"]["Enums"]["meal_slot"]
        }
        Update: {
          alt_choices?: NonNullable<Json>
          day_index?: number
          id?: string
          locked?: boolean
          plan_id?: string
          recipe_id?: string | null
          servings?: number
          skipped?: boolean
          slot?: Database["public"]["Enums"]["meal_slot"]
        }
        Relationships: [
          {
            foreignKeyName: "meal_plan_entries_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "meal_plans"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "meal_plan_entries_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      meal_plans: {
        Row: {
          created_at: string
          days: number
          description: string | null
          id: string
          is_template: boolean
          name: string | null
          persons: number
          score: Json | null
          settings: NonNullable<Json>
          source_plan_id: string | null
          start_date: string
          status: Database["public"]["Enums"]["plan_status"]
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days: number
          description?: string | null
          id?: string
          is_template?: boolean
          name?: string | null
          persons?: number
          score?: Json | null
          settings?: NonNullable<Json>
          source_plan_id?: string | null
          start_date: string
          status?: Database["public"]["Enums"]["plan_status"]
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          days?: number
          description?: string | null
          id?: string
          is_template?: boolean
          name?: string | null
          persons?: number
          score?: Json | null
          settings?: NonNullable<Json>
          source_plan_id?: string | null
          start_date?: string
          status?: Database["public"]["Enums"]["plan_status"]
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meal_plans_source_plan_id_fkey"
            columns: ["source_plan_id"]
            isOneToOne: false
            referencedRelation: "meal_plans"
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
        ComputedFields: never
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
          filters: NonNullable<Json>
          id: string
          meals: string[]
          title: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          days: number
          filters?: NonNullable<Json>
          id?: string
          meals: string[]
          title?: string | null
          user_id?: string
        }
        Update: {
          created_at?: string
          days?: number
          filters?: NonNullable<Json>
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
        ComputedFields: never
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
        ComputedFields: never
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
      pantry_items: {
        Row: {
          expires_on: string | null
          id: string
          ingredient_id: string
          is_opened: boolean
          quantity: number
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          expires_on?: string | null
          id?: string
          ingredient_id: string
          is_opened?: boolean
          quantity: number
          updated_at?: string
          user_id: string
        }
        Update: {
          expires_on?: string | null
          id?: string
          ingredient_id?: string
          is_opened?: boolean
          quantity?: number
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "pantry_items_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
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
          ingredients: NonNullable<Json>
          instructions: Json | null
          main_ingredient_ids: string[]
          meal_types: string[]
          plate_roles: Database["public"]["Enums"]["plate_role"][]
          plate_shares: NonNullable<Json>
          season_tags: string[]
          servings: number
          share_source: Database["public"]["Enums"]["share_source"]
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          batch_friendly?: boolean
          created_at?: string
          description?: string | null
          diet_flags?: string[]
          id?: string
          ingredient_ids?: string[]
          ingredients?: NonNullable<Json>
          instructions?: Json | null
          main_ingredient_ids?: string[]
          meal_types?: string[]
          plate_roles?: Database["public"]["Enums"]["plate_role"][]
          plate_shares?: NonNullable<Json>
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
          ingredients?: NonNullable<Json>
          instructions?: Json | null
          main_ingredient_ids?: string[]
          meal_types?: string[]
          plate_roles?: Database["public"]["Enums"]["plate_role"][]
          plate_shares?: NonNullable<Json>
          season_tags?: string[]
          servings?: number
          share_source?: Database["public"]["Enums"]["share_source"]
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      recipe_ingredients: {
        Row: {
          alt_group: string | null
          estimated: boolean
          id: string
          ingredient_id: string
          is_optional: boolean
          quantity: number
          quantity_max: number | null
          recipe_id: string
          sort_order: number
          unit: string
        }
        ComputedFields: never
        Insert: {
          alt_group?: string | null
          estimated?: boolean
          id?: string
          ingredient_id: string
          is_optional?: boolean
          quantity: number
          quantity_max?: number | null
          recipe_id: string
          sort_order?: number
          unit: string
        }
        Update: {
          alt_group?: string | null
          estimated?: boolean
          id?: string
          ingredient_id?: string
          is_optional?: boolean
          quantity?: number
          quantity_max?: number | null
          recipe_id?: string
          sort_order?: number
          unit?: string
        }
        Relationships: [
          {
            foreignKeyName: "recipe_ingredients_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recipe_ingredients_recipe_id_fkey"
            columns: ["recipe_id"]
            isOneToOne: false
            referencedRelation: "recipes"
            referencedColumns: ["id"]
          },
        ]
      }
      recipes: {
        Row: {
          batch_cookable: boolean
          created_at: string
          dish_type: Database["public"]["Enums"]["dish_type"]
          id: string
          instructions: string | null
          is_active: boolean
          notes: string | null
          prep_ahead: boolean
          slots: Database["public"]["Enums"]["meal_slot"][]
          source: string | null
          title: string
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          batch_cookable?: boolean
          created_at?: string
          dish_type?: Database["public"]["Enums"]["dish_type"]
          id?: string
          instructions?: string | null
          is_active?: boolean
          notes?: string | null
          prep_ahead?: boolean
          slots: Database["public"]["Enums"]["meal_slot"][]
          source?: string | null
          title: string
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          batch_cookable?: boolean
          created_at?: string
          dish_type?: Database["public"]["Enums"]["dish_type"]
          id?: string
          instructions?: string | null
          is_active?: boolean
          notes?: string | null
          prep_ahead?: boolean
          slots?: Database["public"]["Enums"]["meal_slot"][]
          source?: string | null
          title?: string
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      shopping_list_checks: {
        Row: {
          checked: boolean
          checked_packages: number | null
          have_at_home: boolean
          ingredient_id: string
          plan_id: string
        }
        ComputedFields: never
        Insert: {
          checked?: boolean
          checked_packages?: number | null
          have_at_home?: boolean
          ingredient_id: string
          plan_id: string
        }
        Update: {
          checked?: boolean
          checked_packages?: number | null
          have_at_home?: boolean
          ingredient_id?: string
          plan_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shopping_list_checks_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_list_checks_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "meal_plans"
            referencedColumns: ["id"]
          },
        ]
      }
      shopping_list_extras: {
        Row: {
          checked: boolean
          id: string
          ingredient_id: string | null
          label: string
          plan_id: string
          quantity: number | null
          unit: string | null
        }
        ComputedFields: never
        Insert: {
          checked?: boolean
          id?: string
          ingredient_id?: string | null
          label: string
          plan_id: string
          quantity?: number | null
          unit?: string | null
        }
        Update: {
          checked?: boolean
          id?: string
          ingredient_id?: string | null
          label?: string
          plan_id?: string
          quantity?: number | null
          unit?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "shopping_list_extras_ingredient_id_fkey"
            columns: ["ingredient_id"]
            isOneToOne: false
            referencedRelation: "ingredients"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shopping_list_extras_plan_id_fkey"
            columns: ["plan_id"]
            isOneToOne: false
            referencedRelation: "meal_plans"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      clone_seed_for_user: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
    }
    Enums: {
      dish_type: "breakfast" | "soup" | "snack" | "main"
      ingredient_category:
        | "vegetables"
        | "fruit_berries"
        | "dairy"
        | "meat_fish"
        | "eggs"
        | "grains_bread"
        | "legumes"
        | "nuts_seeds"
        | "canned"
        | "frozen"
        | "sauces"
        | "pantry"
      ingredient_role: "veg" | "protein" | "carb" | "fat" | "flavoring"
      meal_slot: "breakfast" | "lunch" | "dinner" | "snack"
      plan_status: "draft" | "active" | "saved" | "archived"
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
  graphql_public: {
    Enums: {},
  },
  public: {
    Enums: {
      dish_type: ["breakfast", "soup", "snack", "main"],
      ingredient_category: [
        "vegetables",
        "fruit_berries",
        "dairy",
        "meat_fish",
        "eggs",
        "grains_bread",
        "legumes",
        "nuts_seeds",
        "canned",
        "frozen",
        "sauces",
        "pantry",
      ],
      ingredient_role: ["veg", "protein", "carb", "fat", "flavoring"],
      meal_slot: ["breakfast", "lunch", "dinner", "snack"],
      plan_status: ["draft", "active", "saved", "archived"],
      plate_role: ["veg", "protein", "carb"],
      share_source: ["computed", "manual"],
    },
  },
} as const
