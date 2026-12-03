export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[];

export type UserRole = "member" | "admin" | "super_admin";
export type AccountStatus = "pending" | "active" | "inactive" | "rejected";
export type EventCategory =
  | "rapat"
  | "proker"
  | "kegiatan_bi"
  | "nasional"
  | "lainnya";
export type AttendanceStatus = "hadir" | "izin" | "sakit" | "alpha";
export type AttendanceMethod = "qr_scan" | "manual" | "selfie_gps";
export type VerificationStatus = "pending" | "approved" | "rejected";
export type AchievementLevel =
  | "universitas"
  | "kabupaten"
  | "provinsi"
  | "nasional"
  | "internasional";
export type BusynessType =
  | "magang"
  | "kkn"
  | "kerja"
  | "organisasi"
  | "pertukaran_pelajar"
  | "lainnya";
export type EventTargetType = "all" | "division" | "specific";
export type AudienceTargetType = "all" | "division";
export type MedsosPlatform =
  | "instagram"
  | "tiktok"
  | "youtube"
  | "linkedin"
  | "x"
  | "lainnya";
export type MedsosReportType = "wajib" | "pribadi";

export interface Database {
  public: {
    Tables: {
      scoring_configs: {
        Row: {
          id: string;
          period_name: string;
          is_active: boolean;
          weight_attendance: number;
          weight_medsos: number;
          weight_achievement: number;
          weight_participation: number;
          target_medsos_reports: number;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          period_name: string;
          is_active?: boolean;
          weight_attendance?: number;
          weight_medsos?: number;
          weight_achievement?: number;
          weight_participation?: number;
          target_medsos_reports?: number;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          period_name?: string;
          is_active?: boolean;
          weight_attendance?: number;
          weight_medsos?: number;
          weight_achievement?: number;
          weight_participation?: number;
          target_medsos_reports?: number;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [];
      };
      profiles: {
        Row: {
          id: string;
          nim: string;
          full_name: string;
          faculty_code: string;
          faculty_name: string;
          prodi_code: string;
          prodi_name: string;
          degree: string;
          division: string;
          batch_year: number;
          whatsapp: string | null;
          personal_email: string | null;
          avatar_url: string | null;
          role: UserRole;
          status: AccountStatus;
          approved_by: string | null;
          approved_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id: string;
          nim: string;
          full_name: string;
          faculty_code: string;
          faculty_name: string;
          prodi_code: string;
          prodi_name: string;
          degree?: string;
          division: string;
          batch_year: number;
          whatsapp?: string | null;
          personal_email?: string | null;
          avatar_url?: string | null;
          role?: UserRole;
          status?: AccountStatus;
          approved_by?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          nim?: string;
          full_name?: string;
          faculty_code?: string;
          faculty_name?: string;
          prodi_code?: string;
          prodi_name?: string;
          degree?: string;
          division?: string;
          batch_year?: number;
          whatsapp?: string | null;
          personal_email?: string | null;
          avatar_url?: string | null;
          role?: UserRole;
          status?: AccountStatus;
          approved_by?: string | null;
          approved_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "profiles_approved_by_fkey";
            columns: ["approved_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      events: {
        Row: {
          id: string;
          title: string;
          description: string | null;
          category: EventCategory;
          location: string;
          latitude: number | null;
          longitude: number | null;
          radius_meters: number;
          start_time: string;
          end_time: string;
          qr_token: string;
          qr_expires_at: string | null;
          target_type: EventTargetType;
          target_divisions: string[] | null;
          is_mandatory: boolean;
          points_weight: number;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string | null;
          category?: EventCategory;
          location: string;
          latitude?: number | null;
          longitude?: number | null;
          radius_meters?: number;
          start_time: string;
          end_time: string;
          qr_token?: string;
          qr_expires_at?: string | null;
          target_type?: EventTargetType;
          target_divisions?: string[] | null;
          is_mandatory?: boolean;
          points_weight?: number;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string | null;
          category?: EventCategory;
          location?: string;
          latitude?: number | null;
          longitude?: number | null;
          radius_meters?: number;
          start_time?: string;
          end_time?: string;
          qr_token?: string;
          qr_expires_at?: string | null;
          target_type?: EventTargetType;
          target_divisions?: string[] | null;
          is_mandatory?: boolean;
          points_weight?: number;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "events_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      event_targets: {
        Row: {
          event_id: string;
          user_id: string;
        };
        Insert: {
          event_id: string;
          user_id: string;
        };
        Update: {
          event_id?: string;
          user_id?: string;
        };
        Relationships: [
          {
            foreignKeyName: "event_targets_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "event_targets_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      attendances: {
        Row: {
          id: string;
          event_id: string;
          user_id: string;
          status: AttendanceStatus;
          method: AttendanceMethod;
          proof_url: string | null;
          checkin_latitude: number | null;
          checkin_longitude: number | null;
          distance_meters: number | null;
          notes: string | null;
          verification_status: VerificationStatus;
          admin_notes: string | null;
          verified_by: string | null;
          verified_at: string | null;
          checked_in_at: string;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          event_id: string;
          user_id: string;
          status?: AttendanceStatus;
          method?: AttendanceMethod;
          proof_url?: string | null;
          checkin_latitude?: number | null;
          checkin_longitude?: number | null;
          distance_meters?: number | null;
          notes?: string | null;
          verification_status?: VerificationStatus;
          admin_notes?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          checked_in_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          event_id?: string;
          user_id?: string;
          status?: AttendanceStatus;
          method?: AttendanceMethod;
          proof_url?: string | null;
          checkin_latitude?: number | null;
          checkin_longitude?: number | null;
          distance_meters?: number | null;
          notes?: string | null;
          verification_status?: VerificationStatus;
          admin_notes?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          checked_in_at?: string;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "attendances_event_id_fkey";
            columns: ["event_id"];
            isOneToOne: false;
            referencedRelation: "events";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendances_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "attendances_verified_by_fkey";
            columns: ["verified_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      medsos_targets: {
        Row: {
          id: string;
          platform: MedsosPlatform;
          account_name: string;
          account_handle: string;
          account_url: string | null;
          instruction: string | null;
          is_active: boolean;
          created_at: string;
        };
        Insert: {
          id?: string;
          platform: MedsosPlatform;
          account_name: string;
          account_handle: string;
          account_url?: string | null;
          instruction?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Update: {
          id?: string;
          platform?: MedsosPlatform;
          account_name?: string;
          account_handle?: string;
          account_url?: string | null;
          instruction?: string | null;
          is_active?: boolean;
          created_at?: string;
        };
        Relationships: [];
      };
      medsos_reports: {
        Row: {
          id: string;
          user_id: string;
          period_month: string;
          report_type: MedsosReportType;
          target_id: string | null;
          platform: string;
          post_url: string | null;
          proof_url: string | null;
          description: string | null;
          verification_status: VerificationStatus;
          admin_notes: string | null;
          verified_by: string | null;
          verified_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          period_month: string;
          report_type: MedsosReportType;
          target_id?: string | null;
          platform: string;
          post_url?: string | null;
          proof_url?: string | null;
          description?: string | null;
          verification_status?: VerificationStatus;
          admin_notes?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          period_month?: string;
          report_type?: MedsosReportType;
          target_id?: string | null;
          platform?: string;
          post_url?: string | null;
          proof_url?: string | null;
          description?: string | null;
          verification_status?: VerificationStatus;
          admin_notes?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "medsos_reports_target_id_fkey";
            columns: ["target_id"];
            isOneToOne: false;
            referencedRelation: "medsos_targets";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "medsos_reports_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "medsos_reports_verified_by_fkey";
            columns: ["verified_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      achievements: {
        Row: {
          id: string;
          user_id: string;
          title: string;
          organizer: string;
          level: AchievementLevel;
          rank_achieved: string;
          event_date: string;
          certificate_url: string;
          verification_status: VerificationStatus;
          admin_notes: string | null;
          verified_by: string | null;
          verified_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          title: string;
          organizer: string;
          level?: AchievementLevel;
          rank_achieved: string;
          event_date: string;
          certificate_url: string;
          verification_status?: VerificationStatus;
          admin_notes?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          title?: string;
          organizer?: string;
          level?: AchievementLevel;
          rank_achieved?: string;
          event_date?: string;
          certificate_url?: string;
          verification_status?: VerificationStatus;
          admin_notes?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "achievements_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "achievements_verified_by_fkey";
            columns: ["verified_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      busyness_records: {
        Row: {
          id: string;
          user_id: string;
          type: BusynessType;
          institution_name: string;
          start_date: string;
          end_date: string | null;
          description: string | null;
          proof_url: string | null;
          verification_status: VerificationStatus;
          admin_notes: string | null;
          verified_by: string | null;
          verified_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          user_id: string;
          type?: BusynessType;
          institution_name: string;
          start_date: string;
          end_date?: string | null;
          description?: string | null;
          proof_url?: string | null;
          verification_status?: VerificationStatus;
          admin_notes?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          user_id?: string;
          type?: BusynessType;
          institution_name?: string;
          start_date?: string;
          end_date?: string | null;
          description?: string | null;
          proof_url?: string | null;
          verification_status?: VerificationStatus;
          admin_notes?: string | null;
          verified_by?: string | null;
          verified_at?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "busyness_records_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "busyness_records_verified_by_fkey";
            columns: ["verified_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      announcements: {
        Row: {
          id: string;
          title: string;
          content: string;
          target_type: AudienceTargetType;
          target_divisions: string[] | null;
          is_pinned: boolean;
          attachment_url: string | null;
          expires_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          content: string;
          target_type?: AudienceTargetType;
          target_divisions?: string[] | null;
          is_pinned?: boolean;
          attachment_url?: string | null;
          expires_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          content?: string;
          target_type?: AudienceTargetType;
          target_divisions?: string[] | null;
          is_pinned?: boolean;
          attachment_url?: string | null;
          expires_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "announcements_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      polls: {
        Row: {
          id: string;
          title: string;
          description: string | null;
          target_type: AudienceTargetType;
          target_divisions: string[] | null;
          is_anonymous: boolean;
          is_active: boolean;
          closes_at: string | null;
          created_by: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: {
          id?: string;
          title: string;
          description?: string | null;
          target_type?: AudienceTargetType;
          target_divisions?: string[] | null;
          is_anonymous?: boolean;
          is_active?: boolean;
          closes_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Update: {
          id?: string;
          title?: string;
          description?: string | null;
          target_type?: AudienceTargetType;
          target_divisions?: string[] | null;
          is_anonymous?: boolean;
          is_active?: boolean;
          closes_at?: string | null;
          created_by?: string | null;
          created_at?: string;
          updated_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "polls_created_by_fkey";
            columns: ["created_by"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
      poll_options: {
        Row: {
          id: string;
          poll_id: string;
          option_text: string;
          sort_order: number;
        };
        Insert: {
          id?: string;
          poll_id: string;
          option_text: string;
          sort_order?: number;
        };
        Update: {
          id?: string;
          poll_id?: string;
          option_text?: string;
          sort_order?: number;
        };
        Relationships: [
          {
            foreignKeyName: "poll_options_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "polls";
            referencedColumns: ["id"];
          },
        ];
      };
      poll_votes: {
        Row: {
          id: string;
          poll_id: string;
          option_id: string;
          user_id: string;
          voted_at: string;
        };
        Insert: {
          id?: string;
          poll_id: string;
          option_id: string;
          user_id: string;
          voted_at?: string;
        };
        Update: {
          id?: string;
          poll_id?: string;
          option_id?: string;
          user_id?: string;
          voted_at?: string;
        };
        Relationships: [
          {
            foreignKeyName: "poll_votes_option_id_fkey";
            columns: ["option_id"];
            isOneToOne: false;
            referencedRelation: "poll_options";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poll_votes_poll_id_fkey";
            columns: ["poll_id"];
            isOneToOne: false;
            referencedRelation: "polls";
            referencedColumns: ["id"];
          },
          {
            foreignKeyName: "poll_votes_user_id_fkey";
            columns: ["user_id"];
            isOneToOne: false;
            referencedRelation: "profiles";
            referencedColumns: ["id"];
          },
        ];
      };
    };
    Views: {
      v_member_scores: {
        Row: {
          user_id: string;
          nim: string;
          full_name: string;
          faculty_name: string;
          prodi_name: string;
          division: string;
          avatar_url: string | null;
          hadir_count: number;
          medsos_wajib_count: number;
          medsos_pribadi_count: number;
          achievement_count: number;
          poll_vote_count: number;
          score_attendance: number;
          score_medsos: number;
          score_achievement: number;
          score_participation: number;
          total_score: number;
        };
        Relationships: [];
      };
    };
    Functions: {
      get_leaderboard_scores: {
        Args: Record<PropertyKey, never>;
        Returns: {
          user_id: string;
          nim: string;
          full_name: string;
          faculty_name: string;
          prodi_name: string;
          division: string;
          avatar_url: string | null;
          hadir_count: number;
          medsos_wajib_count: number;
          medsos_pribadi_count: number;
          achievement_count: number;
          poll_vote_count: number;
          score_attendance: number;
          score_medsos: number;
          score_achievement: number;
          score_participation: number;
          total_score: number;
        }[];
      };
      is_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_super_admin: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
      is_active_user: {
        Args: Record<PropertyKey, never>;
        Returns: boolean;
      };
    };
    Enums: {
      user_role: UserRole;
      account_status: AccountStatus;
      event_category: EventCategory;
      attendance_status: AttendanceStatus;
      attendance_method: AttendanceMethod;
      verification_status: VerificationStatus;
      achievement_level: AchievementLevel;
      busyness_type: BusynessType;
    };
    CompositeTypes: {
      [_ in never]: never;
    };
  };
}

export type Tables<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Row"];
export type TablesInsert<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Insert"];
export type TablesUpdate<T extends keyof Database["public"]["Tables"]> =
  Database["public"]["Tables"][T]["Update"];
export type Views<T extends keyof Database["public"]["Views"]> =
  Database["public"]["Views"][T]["Row"];
export type MemberScore = Views<"v_member_scores">;

