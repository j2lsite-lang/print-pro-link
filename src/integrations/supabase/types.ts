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
    PostgrestVersion: "14.1"
  }
  public: {
    Tables: {
      addresses: {
        Row: {
          city: string
          company: string | null
          country: string
          created_at: string
          email: string | null
          first_name: string
          house_number: string | null
          id: string
          is_default: boolean | null
          label: string | null
          last_name: string
          phone: string | null
          postal_code: string
          street: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          city: string
          company?: string | null
          country?: string
          created_at?: string
          email?: string | null
          first_name: string
          house_number?: string | null
          id?: string
          is_default?: boolean | null
          label?: string | null
          last_name: string
          phone?: string | null
          postal_code: string
          street: string
          user_id?: string | null
        }
        Update: {
          city?: string
          company?: string | null
          country?: string
          created_at?: string
          email?: string | null
          first_name?: string
          house_number?: string | null
          id?: string
          is_default?: boolean | null
          label?: string | null
          last_name?: string
          phone?: string | null
          postal_code?: string
          street?: string
          user_id?: string | null
        }
        Relationships: []
      }
      callback_requests: {
        Row: {
          created_at: string
          id: string
          message: string | null
          name: string
          phone: string
          status: string
          subject: string | null
          time_slot: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message?: string | null
          name: string
          phone: string
          status?: string
          subject?: string | null
          time_slot?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          message?: string | null
          name?: string
          phone?: string
          status?: string
          subject?: string | null
          time_slot?: string | null
        }
        Relationships: []
      }
      cart_items: {
        Row: {
          cart_id: string
          copies: number
          created_at: string
          currency: string | null
          file_url: string | null
          id: string
          options: NonNullable<Json>
          original_file_name: string | null
          product_name: string
          quantity: number
          sku: string
          unit_price: number | null
        }
        ComputedFields: never
        Insert: {
          cart_id: string
          copies?: number
          created_at?: string
          currency?: string | null
          file_url?: string | null
          id?: string
          options?: NonNullable<Json>
          original_file_name?: string | null
          product_name: string
          quantity?: number
          sku: string
          unit_price?: number | null
        }
        Update: {
          cart_id?: string
          copies?: number
          created_at?: string
          currency?: string | null
          file_url?: string | null
          id?: string
          options?: NonNullable<Json>
          original_file_name?: string | null
          product_name?: string
          quantity?: number
          sku?: string
          unit_price?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "cart_items_cart_id_fkey"
            columns: ["cart_id"]
            isOneToOne: false
            referencedRelation: "carts"
            referencedColumns: ["id"]
          },
        ]
      }
      carts: {
        Row: {
          created_at: string
          id: string
          session_id: string | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          session_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          session_id?: string | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: []
      }
      cities: {
        Row: {
          cp: string
          created_at: string
          department: string | null
          id: string
          name: string
          region: string
          slug: string
        }
        ComputedFields: never
        Insert: {
          cp: string
          created_at?: string
          department?: string | null
          id?: string
          name: string
          region: string
          slug: string
        }
        Update: {
          cp?: string
          created_at?: string
          department?: string | null
          id?: string
          name?: string
          region?: string
          slug?: string
        }
        Relationships: []
      }
      devis_requests: {
        Row: {
          created_at: string
          email: string
          id: string
          message: string | null
          name: string
          phone: string | null
          product: string | null
          status: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          message?: string | null
          name: string
          phone?: string | null
          product?: string | null
          status?: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          message?: string | null
          name?: string
          phone?: string | null
          product?: string | null
          status?: string
        }
        Relationships: []
      }
      email_send_log: {
        Row: {
          created_at: string
          error_message: string | null
          id: string
          message_id: string | null
          metadata: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email: string
          status: string
          template_name: string
        }
        Update: {
          created_at?: string
          error_message?: string | null
          id?: string
          message_id?: string | null
          metadata?: Json | null
          recipient_email?: string
          status?: string
          template_name?: string
        }
        Relationships: []
      }
      email_send_state: {
        Row: {
          auth_email_ttl_minutes: number
          batch_size: number
          id: number
          retry_after_until: string | null
          send_delay_ms: number
          transactional_email_ttl_minutes: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Update: {
          auth_email_ttl_minutes?: number
          batch_size?: number
          id?: number
          retry_after_until?: string | null
          send_delay_ms?: number
          transactional_email_ttl_minutes?: number
          updated_at?: string
        }
        Relationships: []
      }
      email_unsubscribe_tokens: {
        Row: {
          created_at: string
          email: string
          id: string
          token: string
          used_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          token: string
          used_at?: string | null
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          token?: string
          used_at?: string | null
        }
        Relationships: []
      }
      merchant_price_observations: {
        Row: {
          config_key: string
          observed_at: string
          sku: string
          supplier_ht: number
        }
        ComputedFields: never
        Insert: {
          config_key: string
          observed_at?: string
          sku: string
          supplier_ht: number
        }
        Update: {
          config_key?: string
          observed_at?: string
          sku?: string
          supplier_ht?: number
        }
        Relationships: []
      }
      merchant_refresh_attempts: {
        Row: {
          attempted_at: string
          sku: string
          status: number
        }
        ComputedFields: never
        Insert: {
          attempted_at?: string
          sku: string
          status?: number
        }
        Update: {
          attempted_at?: string
          sku?: string
          status?: number
        }
        Relationships: []
      }
      merchant_refresh_runs: {
        Row: {
          id: number
          priced: number
          started_at: string
        }
        ComputedFields: never
        Insert: {
          id?: never
          priced?: number
          started_at?: string
        }
        Update: {
          id?: never
          priced?: number
          started_at?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          copies: number
          created_at: string
          file_url: string | null
          id: string
          options: NonNullable<Json>
          order_id: string
          price_breakdown: Json | null
          product_name: string
          quantity: number
          sku: string
        }
        ComputedFields: never
        Insert: {
          copies?: number
          created_at?: string
          file_url?: string | null
          id?: string
          options?: NonNullable<Json>
          order_id: string
          price_breakdown?: Json | null
          product_name: string
          quantity?: number
          sku: string
        }
        Update: {
          copies?: number
          created_at?: string
          file_url?: string | null
          id?: string
          options?: NonNullable<Json>
          order_id?: string
          price_breakdown?: Json | null
          product_name?: string
          quantity?: number
          sku?: string
        }
        Relationships: [
          {
            foreignKeyName: "order_items_order_id_fkey"
            columns: ["order_id"]
            isOneToOne: false
            referencedRelation: "orders"
            referencedColumns: ["id"]
          },
        ]
      }
      orders: {
        Row: {
          billing_address_id: string | null
          created_at: string
          currency: string | null
          customer_reference: string | null
          deduplication_id: string
          id: string
          po_number: string | null
          printcom_order_number: string | null
          shipping_address_id: string | null
          shipping_cost: number | null
          shipping_method: Json | null
          status: string
          total: number | null
          updated_at: string
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          billing_address_id?: string | null
          created_at?: string
          currency?: string | null
          customer_reference?: string | null
          deduplication_id?: string
          id?: string
          po_number?: string | null
          printcom_order_number?: string | null
          shipping_address_id?: string | null
          shipping_cost?: number | null
          shipping_method?: Json | null
          status?: string
          total?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Update: {
          billing_address_id?: string | null
          created_at?: string
          currency?: string | null
          customer_reference?: string | null
          deduplication_id?: string
          id?: string
          po_number?: string | null
          printcom_order_number?: string | null
          shipping_address_id?: string | null
          shipping_cost?: number | null
          shipping_method?: Json | null
          status?: string
          total?: number | null
          updated_at?: string
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "orders_billing_address_id_fkey"
            columns: ["billing_address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "orders_shipping_address_id_fkey"
            columns: ["shipping_address_id"]
            isOneToOne: false
            referencedRelation: "addresses"
            referencedColumns: ["id"]
          },
        ]
      }
      printcom_catalog_cache: {
        Row: {
          body: string
          cache_key: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          body: string
          cache_key: string
          updated_at?: string
        }
        Update: {
          body?: string
          cache_key?: string
          updated_at?: string
        }
        Relationships: []
      }
      product_categories: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          name: string
          parent_id: string | null
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          parent_id?: string | null
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          parent_id?: string | null
          slug?: string
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_categories_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      product_category_mappings: {
        Row: {
          category_id: string
          created_at: string
          id: string
          sku: string
        }
        ComputedFields: never
        Insert: {
          category_id: string
          created_at?: string
          id?: string
          sku: string
        }
        Update: {
          category_id?: string
          created_at?: string
          id?: string
          sku?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_category_mappings_category_id_fkey"
            columns: ["category_id"]
            isOneToOne: false
            referencedRelation: "product_categories"
            referencedColumns: ["id"]
          },
        ]
      }
      product_image_mirror: {
        Row: {
          byte_size: number
          content_type: string
          created_at: string
          source_key: string
          storage_path: string
        }
        ComputedFields: never
        Insert: {
          byte_size: number
          content_type: string
          created_at?: string
          source_key: string
          storage_path: string
        }
        Update: {
          byte_size?: number
          content_type?: string
          created_at?: string
          source_key?: string
          storage_path?: string
        }
        Relationships: []
      }
      product_images: {
        Row: {
          created_at: string
          id: string
          image_url: string
          sku: string
          sort_order: number
          source: string | null
          thumbnail_url: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          sku: string
          sort_order?: number
          source?: string | null
          thumbnail_url?: string | null
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          sku?: string
          sort_order?: number
          source?: string | null
          thumbnail_url?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      product_theme_mappings: {
        Row: {
          created_at: string
          id: string
          sku: string
          theme_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          sku: string
          theme_id: string
        }
        Update: {
          created_at?: string
          id?: string
          sku?: string
          theme_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "product_theme_mappings_theme_id_fkey"
            columns: ["theme_id"]
            isOneToOne: false
            referencedRelation: "product_themes"
            referencedColumns: ["id"]
          },
        ]
      }
      product_themes: {
        Row: {
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          name: string
          slug: string
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          slug: string
          sort_order?: number
        }
        Update: {
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          slug?: string
          sort_order?: number
        }
        Relationships: []
      }
      profiles: {
        Row: {
          company: string | null
          created_at: string
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          company?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          company?: string | null
          created_at?: string
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      quote_requests: {
        Row: {
          address: string | null
          city: string | null
          company: string | null
          created_at: string
          currency: string
          delivery_address: Json | null
          email: string
          estimated_total: number | null
          estimated_total_ht: number | null
          estimated_total_ttc: number | null
          id: string
          items: NonNullable<Json>
          message: string | null
          name: string
          phone: string | null
          postal_code: string | null
          products_total_ht: number | null
          reference: string
          shipping_amount_ht: number
          shipping_cost: number | null
          shipping_method: string | null
          shipping_status: string | null
          status: string
          supplier_shipping_ht: number | null
          vat_amount: number | null
          vat_rate: number | null
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          city?: string | null
          company?: string | null
          created_at?: string
          currency?: string
          delivery_address?: Json | null
          email: string
          estimated_total?: number | null
          estimated_total_ht?: number | null
          estimated_total_ttc?: number | null
          id?: string
          items?: NonNullable<Json>
          message?: string | null
          name: string
          phone?: string | null
          postal_code?: string | null
          products_total_ht?: number | null
          reference: string
          shipping_amount_ht?: number
          shipping_cost?: number | null
          shipping_method?: string | null
          shipping_status?: string | null
          status?: string
          supplier_shipping_ht?: number | null
          vat_amount?: number | null
          vat_rate?: number | null
        }
        Update: {
          address?: string | null
          city?: string | null
          company?: string | null
          created_at?: string
          currency?: string
          delivery_address?: Json | null
          email?: string
          estimated_total?: number | null
          estimated_total_ht?: number | null
          estimated_total_ttc?: number | null
          id?: string
          items?: NonNullable<Json>
          message?: string | null
          name?: string
          phone?: string | null
          postal_code?: string | null
          products_total_ht?: number | null
          reference?: string
          shipping_amount_ht?: number
          shipping_cost?: number | null
          shipping_method?: string | null
          shipping_status?: string | null
          status?: string
          supplier_shipping_ht?: number | null
          vat_amount?: number | null
          vat_rate?: number | null
        }
        Relationships: []
      }
      suppressed_emails: {
        Row: {
          created_at: string
          email: string
          id: string
          metadata: Json | null
          reason: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          email: string
          id?: string
          metadata?: Json | null
          reason: string
        }
        Update: {
          created_at?: string
          email?: string
          id?: string
          metadata?: Json | null
          reason?: string
        }
        Relationships: []
      }
      uploads: {
        Row: {
          created_at: string
          file_url: string
          id: string
          mime_type: string | null
          original_name: string
          preflight_result: Json | null
          preflight_status: string | null
          size_bytes: number | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          file_url: string
          id?: string
          mime_type?: string | null
          original_name: string
          preflight_result?: Json | null
          preflight_status?: string | null
          size_bytes?: number | null
          user_id?: string | null
        }
        Update: {
          created_at?: string
          file_url?: string
          id?: string
          mime_type?: string | null
          original_name?: string
          preflight_result?: Json | null
          preflight_status?: string | null
          size_bytes?: number | null
          user_id?: string | null
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      delete_email: {
        Args: { message_id: number; queue_name: string }
        Returns: boolean
      }
      email_queue_dispatch: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      enqueue_email: {
        Args: { payload: Json; queue_name: string }
        Returns: number
      }
      move_to_dlq: {
        Args: {
          dlq_name: string
          message_id: number
          payload: Json
          source_queue: string
        }
        Returns: number
      }
      read_email_batch: {
        Args: { batch_size: number; queue_name: string; vt: number }
        Returns: {
          message: Json
          msg_id: number
          read_ct: number
        }[]
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user"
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
      app_role: ["admin", "moderator", "user"],
    },
  },
} as const
