export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type DatabaseTable<Row, Insert, Update = Partial<Row>> = {
  Row: Row;
  Insert: Insert;
  Update: Update;
  Relationships: [];
};

export type Database = {
  __InternalSupabase: {
    PostgrestVersion: "17.1";
  };
  public: {
    Tables: {
      profiles: DatabaseTable<
        {
          about: string;
          avatar_path: string | null;
          business: string;
          created_at: string;
          id: string;
          name: string;
          ward: string;
        },
        {
          about?: string;
          business?: string;
          created_at?: string;
          id: string;
          name?: string;
          avatar_path?: string | null;
          ward?: string;
        }
      >;
      user_privacy: DatabaseTable<
        {
          user_id: string;
          profile_photo_visibility: "everyone" | "contacts" | "nobody";
          status_visibility: "everyone" | "contacts" | "nobody";
          chat_visibility: "everyone" | "contacts" | "nobody";
          updated_at: string;
        },
        {
          user_id: string;
          profile_photo_visibility?: "everyone" | "contacts" | "nobody";
          status_visibility?: "everyone" | "contacts" | "nobody";
          chat_visibility?: "everyone" | "contacts" | "nobody";
          updated_at?: string;
        }
      >;
      user_roles: DatabaseTable<
        { user_id: string; role: "admin" | "moderator" | "user" | "poster"; created_at: string },
        { user_id: string; role: "admin" | "moderator" | "user" | "poster"; created_at?: string }
      >;
      chats: DatabaseTable<
        {
          id: string;
          kind: "direct" | "group" | "channel";
          title: string;
          ward: string;
          description: string;
          created_by: string;
          created_at: string;
        },
        {
          id?: string;
          kind: "direct" | "group" | "channel";
          title?: string;
          ward?: string;
          description?: string;
          created_by: string;
          created_at?: string;
        }
      >;
      chat_members: DatabaseTable<
        {
          chat_id: string;
          user_id: string;
          role: "owner" | "admin" | "member";
          muted: boolean;
          joined_at: string;
        },
        {
          chat_id: string;
          user_id: string;
          role?: "owner" | "admin" | "member";
          muted?: boolean;
          joined_at?: string;
        }
      >;
      messages: DatabaseTable<
        {
          id: string;
          chat_id: string;
          sender_id: string;
          client_id: string;
          kind: "text" | "voice" | "image" | "document" | "product";
          body: Json;
          media_path: string | null;
          created_at: string;
          edited_at: string | null;
        },
        {
          id?: string;
          chat_id: string;
          sender_id: string;
          client_id: string;
          kind: "text" | "voice" | "image" | "document" | "product";
          body: Json;
          media_path?: string | null;
          created_at?: string;
          edited_at?: string | null;
        }
      >;
      message_reactions: DatabaseTable<
        {
          chat_id: string;
          client_id: string;
          user_id: string;
          emoji: string;
          created_at: string;
        },
        {
          chat_id: string;
          client_id: string;
          user_id: string;
          emoji: string;
          created_at?: string;
        }
      >;
      message_receipts: DatabaseTable<
        {
          message_id: string;
          user_id: string;
          delivered_at: string | null;
          read_at: string | null;
        },
        {
          message_id: string;
          user_id: string;
          delivered_at?: string | null;
          read_at?: string | null;
        }
      >;
      businesses: DatabaseTable<
        {
          id: string;
          owner_id: string;
          name: string;
          category: string;
          ward: string;
          review_status: "pending" | "approved" | "rejected";
          hours: string;
          about: string;
          logo_path: string | null;
          contact_phone: string;
          created_at: string;
        },
        {
          id?: string;
          owner_id: string;
          name: string;
          category: string;
          ward: string;
          review_status?: "pending" | "approved" | "rejected";
          hours?: string;
          about?: string;
          logo_path?: string | null;
          contact_phone?: string;
          created_at?: string;
        }
      >;
      catalog_items: DatabaseTable<
        {
          id: string;
          business_id: string;
          name: string;
          price: number;
          unit: string;
          in_stock: boolean;
          image_path: string | null;
          created_at: string;
        },
        {
          id?: string;
          business_id: string;
          name: string;
          price: number;
          unit: string;
          in_stock?: boolean;
          image_path?: string | null;
          created_at?: string;
        }
      >;
      artisans: DatabaseTable<
        {
          id: string;
          user_id: string;
          name: string;
          trade: string;
          ward: string;
          email: string;
          phone: string;
          about: string;
          review_status: "pending" | "approved" | "rejected";
          created_at: string;
        },
        {
          id?: string;
          user_id: string;
          name: string;
          trade: string;
          ward: string;
          email: string;
          phone?: string;
          about?: string;
          review_status?: "pending" | "approved" | "rejected";
          created_at?: string;
        }
      >;
      status_updates: DatabaseTable<
        {
          id: string;
          author_id: string;
          author_name: string;
          text: string;
          media_path: string | null;
          created_at: string;
          expires_at: string;
        },
        {
          id?: string;
          author_id: string;
          author_name: string;
          text: string;
          media_path?: string | null;
          created_at?: string;
          expires_at?: string;
        }
      >;
      community_announcements: DatabaseTable<
        {
          id: string;
          publisher_id: string;
          title: string;
          body: string;
          ward: string;
          created_at: string;
        },
        {
          id?: string;
          publisher_id: string;
          title: string;
          body: string;
          ward?: string;
          created_at?: string;
        }
      >;
      moderation_reports: DatabaseTable<
        {
          id: string;
          reporter_id: string;
          target_kind: "artisan" | "business" | "status_update" | "community_announcement";
          target_id: string;
          reason: string;
          status: "open" | "resolved" | "dismissed";
          reviewed_by: string | null;
          reviewed_at: string | null;
          created_at: string;
        },
        {
          id?: string;
          reporter_id: string;
          target_kind: "artisan" | "business" | "status_update" | "community_announcement";
          target_id: string;
          reason: string;
          status?: "open" | "resolved" | "dismissed";
          reviewed_by?: string | null;
          reviewed_at?: string | null;
          created_at?: string;
        }
      >;
      emergency_contacts: DatabaseTable<
        {
          id: string;
          name: string;
          phone: string;
          note: string;
          created_at: string;
          updated_at: string;
        },
        {
          id?: string;
          name: string;
          phone: string;
          note?: string;
          created_at?: string;
          updated_at?: string;
        }
      >;
    };
    Views: { [_ in never]: never };
    Functions: {
      update_business_logo: {
        Args: { _business_id: string; _logo_path: string | null };
        Returns: string | null;
      };
      owns_business_catalog_media: {
        Args: { _business_id: string };
        Returns: boolean;
      };
      has_role: {
        Args: { _user_id: string; _role: string };
        Returns: boolean;
      };
      get_unread_message_counts: {
        Args: Record<PropertyKey, never>;
        Returns: { chat_id: string; unread_count: number }[];
      };
      edit_own_text_message: {
        Args: { _client_id: string; _text: string };
        Returns: boolean;
      };
      delete_own_text_message: {
        Args: { _client_id: string };
        Returns: boolean;
      };
      admin_get_user_email: {
        Args: { _user_id: string };
        Returns: string;
      };
      admin_list_users: {
        Args: Record<PropertyKey, never>;
        Returns: {
          id: string;
          email: string | null;
          name: string;
          about: string;
          ward: string;
          business: string;
          created_at: string;
          banned_until: string | null;
          roles: ("admin" | "moderator" | "user" | "poster")[];
        }[];
      };
      are_direct_contacts: {
        Args: { _user_id: string };
        Returns: boolean;
      };
      can_view_profile_photo: {
        Args: { _user_id: string };
        Returns: boolean;
      };
      can_view_status: {
        Args: { _user_id: string };
        Returns: boolean;
      };
      can_start_direct_chat: {
        Args: { _recipient_id: string };
        Returns: boolean;
      };
      visible_profile_avatars: {
        Args: { _user_ids: string[] };
        Returns: { user_id: string; object_name: string }[];
      };
      set_business_contact_phone: {
        Args: { _business_id: string; _phone: string };
        Returns: string;
      };
      update_business_profile: {
        Args: {
          _business_id: string;
          _name: string;
          _category: string;
          _ward: string;
          _hours: string;
          _about: string;
        };
        Returns: string;
      };
      lookup_user_by_email: {
        Args: { _email: string };
        Returns: { id: string; name: string; ward: string }[];
      };
      open_direct_chat: {
        Args: { _recipient_id: string };
        Returns: string;
      };
      is_chat_member: {
        Args: { _chat_id: string };
        Returns: boolean;
      };
      is_chat_admin: {
        Args: { _chat_id: string };
        Returns: boolean;
      };
      is_chat_creator: {
        Args: { _chat_id: string };
        Returns: boolean;
      };
      can_post_to_chat: {
        Args: { _chat_id: string };
        Returns: boolean;
      };
      is_user_blocked: {
        Args: { _user_id: string };
        Returns: boolean;
      };
      set_user_blocked: {
        Args: { _blocked: boolean; _user_id: string };
        Returns: undefined;
      };
      set_chat_muted: {
        Args: { _chat_id: string; _muted: boolean };
        Returns: undefined;
      };
      manage_chat_member: {
        Args: {
          _action: string;
          _chat_id: string;
          _role?: string | null;
          _target_user_id: string;
        };
        Returns: undefined;
      };
      update_chat_profile: {
        Args: {
          _chat_id: string;
          _description: string;
          _title: string;
          _ward: string;
        };
        Returns: undefined;
      };
    };
    Enums: { [_ in never]: never };
    CompositeTypes: { [_ in never]: never };
  };
};

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">;

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">];

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R;
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R;
      }
      ? R
      : never
    : never;

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I;
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I;
      }
      ? I
      : never
    : never;

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    keyof DefaultSchema["Tables"] | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U;
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U;
      }
      ? U
      : never
    : never;

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    keyof DefaultSchema["Enums"] | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never;

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    keyof DefaultSchema["CompositeTypes"] | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals;
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals;
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never;

export const Constants = {
  public: {
    Enums: {},
  },
} as const;
