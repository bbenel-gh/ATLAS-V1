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
      admin_audit: {
        Row: {
          action: string
          at: string
          changed: string[]
          id: number
          staff_id: string | null
          target_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          at?: string
          changed?: string[]
          id?: never
          staff_id?: string | null
          target_id?: string | null
        }
        Update: {
          action?: string
          at?: string
          changed?: string[]
          id?: never
          staff_id?: string | null
          target_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "admin_audit_staff_id_fkey"
            columns: ["staff_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_calls: {
        Row: {
          created_at: string
          id: number
          input: Json | null
          job: Database["public"]["Enums"]["ai_job"]
          latency_ms: number | null
          model: string
          ok: boolean
          output: Json | null
          pupil_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: never
          input?: Json | null
          job: Database["public"]["Enums"]["ai_job"]
          latency_ms?: number | null
          model: string
          ok: boolean
          output?: Json | null
          pupil_id?: string | null
        }
        Update: {
          created_at?: string
          id?: never
          input?: Json | null
          job?: Database["public"]["Enums"]["ai_job"]
          latency_ms?: number | null
          model?: string
          ok?: boolean
          output?: Json | null
          pupil_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "ai_calls_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "ai_calls_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
        ]
      }
      app_settings: {
        Row: {
          global_daily_ai_cap: number
          handwriting_enabled: boolean
          id: boolean
          public_signup_enabled: boolean
          signups_per_device_per_day: number
          updated_at: string
          updated_by: string | null
        }
        ComputedFields: never
        Insert: {
          global_daily_ai_cap?: number
          handwriting_enabled?: boolean
          id?: boolean
          public_signup_enabled?: boolean
          signups_per_device_per_day?: number
          updated_at?: string
          updated_by?: string | null
        }
        Update: {
          global_daily_ai_cap?: number
          handwriting_enabled?: boolean
          id?: boolean
          public_signup_enabled?: boolean
          signups_per_device_per_day?: number
          updated_at?: string
          updated_by?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "app_settings_updated_by_fkey"
            columns: ["updated_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      attempts: {
        Row: {
          ai_fallback: boolean
          answer: string | null
          answer_verdict: Database["public"]["Enums"]["ai_verdict"] | null
          changed_answer: boolean
          check_item_id: string | null
          client_created_at: string | null
          created_at: string
          id: string
          input_mode: Database["public"]["Enums"]["input_mode"]
          misconception_codes: string[]
          pupil_id: string
          read_back: string | null
          read_back_confirmed: boolean | null
          reason: string | null
          reason_input_mode: Database["public"]["Enums"]["input_mode"] | null
          reasoning_verdict: Database["public"]["Enums"]["ai_verdict"] | null
          round: number
          segment_id: string
          sure: boolean | null
          tap_answer: string | null
          tap_reason: string | null
          time_taken_ms: number | null
          try_number: number
          video_version_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_fallback?: boolean
          answer?: string | null
          answer_verdict?: Database["public"]["Enums"]["ai_verdict"] | null
          changed_answer?: boolean
          check_item_id?: string | null
          client_created_at?: string | null
          created_at?: string
          id?: string
          input_mode: Database["public"]["Enums"]["input_mode"]
          misconception_codes?: string[]
          pupil_id: string
          read_back?: string | null
          read_back_confirmed?: boolean | null
          reason?: string | null
          reason_input_mode?: Database["public"]["Enums"]["input_mode"] | null
          reasoning_verdict?: Database["public"]["Enums"]["ai_verdict"] | null
          round?: number
          segment_id: string
          sure?: boolean | null
          tap_answer?: string | null
          tap_reason?: string | null
          time_taken_ms?: number | null
          try_number: number
          video_version_id?: string | null
        }
        Update: {
          ai_fallback?: boolean
          answer?: string | null
          answer_verdict?: Database["public"]["Enums"]["ai_verdict"] | null
          changed_answer?: boolean
          check_item_id?: string | null
          client_created_at?: string | null
          created_at?: string
          id?: string
          input_mode?: Database["public"]["Enums"]["input_mode"]
          misconception_codes?: string[]
          pupil_id?: string
          read_back?: string | null
          read_back_confirmed?: boolean | null
          reason?: string | null
          reason_input_mode?: Database["public"]["Enums"]["input_mode"] | null
          reasoning_verdict?: Database["public"]["Enums"]["ai_verdict"] | null
          round?: number
          segment_id?: string
          sure?: boolean | null
          tap_answer?: string | null
          tap_reason?: string | null
          time_taken_ms?: number | null
          try_number?: number
          video_version_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "attempts_check_item_id_fkey"
            columns: ["check_item_id"]
            isOneToOne: false
            referencedRelation: "check_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempts_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "attempts_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempts_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "admin_stall_counts"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "attempts_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "attempts_video_version_id_fkey"
            columns: ["video_version_id"]
            isOneToOne: false
            referencedRelation: "video_versions"
            referencedColumns: ["id"]
          },
        ]
      }
      check_items: {
        Row: {
          accepted_answers: string[]
          created_at: string
          id: string
          misconception_codes: string[]
          question: string
          reason_options: NonNullable<Json>
          reference_reasoning: string
          segment_id: string
          tap_only: boolean
          tap_options: NonNullable<Json>
          try_number: number
          tap_correct: boolean[] | null
        }
        ComputedFields: "tap_correct"
        Insert: {
          accepted_answers?: string[]
          created_at?: string
          id?: string
          misconception_codes?: string[]
          question: string
          reason_options?: NonNullable<Json>
          reference_reasoning?: string
          segment_id: string
          tap_only?: boolean
          tap_options?: NonNullable<Json>
          try_number: number
        }
        Update: {
          accepted_answers?: string[]
          created_at?: string
          id?: string
          misconception_codes?: string[]
          question?: string
          reason_options?: NonNullable<Json>
          reference_reasoning?: string
          segment_id?: string
          tap_only?: boolean
          tap_options?: NonNullable<Json>
          try_number?: number
        }
        Relationships: [
          {
            foreignKeyName: "check_items_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "admin_stall_counts"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "check_items_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      check_results: {
        Row: {
          answer_mode: string
          answer_text: string
          attempt_id: string
          check_item_id: string | null
          created_at: string
          flag_id: string | null
          id: number
          pupil_id: string
          reason_mode: string
          reason_text: string
          recheck_item_id: string | null
          result: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          answer_mode: string
          answer_text: string
          attempt_id: string
          check_item_id?: string | null
          created_at?: string
          flag_id?: string | null
          id?: never
          pupil_id: string
          reason_mode: string
          reason_text: string
          recheck_item_id?: string | null
          result: NonNullable<Json>
        }
        Update: {
          answer_mode?: string
          answer_text?: string
          attempt_id?: string
          check_item_id?: string | null
          created_at?: string
          flag_id?: string | null
          id?: never
          pupil_id?: string
          reason_mode?: string
          reason_text?: string
          recheck_item_id?: string | null
          result?: NonNullable<Json>
        }
        Relationships: [
          {
            foreignKeyName: "check_results_check_item_id_fkey"
            columns: ["check_item_id"]
            isOneToOne: false
            referencedRelation: "check_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_results_flag_id_fkey"
            columns: ["flag_id"]
            isOneToOne: false
            referencedRelation: "flags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_results_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "check_results_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "check_results_recheck_item_id_fkey"
            columns: ["recheck_item_id"]
            isOneToOne: false
            referencedRelation: "recheck_items"
            referencedColumns: ["id"]
          },
        ]
      }
      class_topics: {
        Row: {
          class_id: string
          set_at: string
          set_by: string | null
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          class_id: string
          set_at?: string
          set_by?: string | null
          topic_id: string
        }
        Update: {
          class_id?: string
          set_at?: string
          set_by?: string | null
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "class_topics_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_topics_set_by_fkey"
            columns: ["set_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "class_topics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "class_topics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "class_topics_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      classes: {
        Row: {
          created_at: string
          id: string
          join_code: string | null
          level: string
          name: string
          school_id: string | null
          teacher_id: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          join_code?: string | null
          level?: string
          name: string
          school_id?: string | null
          teacher_id?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          join_code?: string | null
          level?: string
          name?: string
          school_id?: string | null
          teacher_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "classes_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "classes_teacher_id_fkey"
            columns: ["teacher_id"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      consents: {
        Row: {
          form_ref: string | null
          given_at: string
          id: string
          method: Database["public"]["Enums"]["consent_method"]
          pupil_id: string
          recorded_by: string | null
          withdrawn_at: string | null
        }
        ComputedFields: never
        Insert: {
          form_ref?: string | null
          given_at?: string
          id?: string
          method: Database["public"]["Enums"]["consent_method"]
          pupil_id: string
          recorded_by?: string | null
          withdrawn_at?: string | null
        }
        Update: {
          form_ref?: string | null
          given_at?: string
          id?: string
          method?: Database["public"]["Enums"]["consent_method"]
          pupil_id?: string
          recorded_by?: string | null
          withdrawn_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "consents_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "consents_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "consents_recorded_by_fkey"
            columns: ["recorded_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_answers: {
        Row: {
          ai_notes: Json | null
          answer: string | null
          answer_option: number | null
          approved_at: string | null
          approved_by: string | null
          approved_points: number[] | null
          attempt_id: string
          borderline: boolean
          created_at: string
          id: string
          item_id: string
          marking_started_at: string | null
          marks_awarded: number | null
          pupil_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_notes?: Json | null
          answer?: string | null
          answer_option?: number | null
          approved_at?: string | null
          approved_by?: string | null
          approved_points?: number[] | null
          attempt_id: string
          borderline?: boolean
          created_at?: string
          id?: string
          item_id: string
          marking_started_at?: string | null
          marks_awarded?: number | null
          pupil_id: string
          updated_at?: string
        }
        Update: {
          ai_notes?: Json | null
          answer?: string | null
          answer_option?: number | null
          approved_at?: string | null
          approved_by?: string | null
          approved_points?: number[] | null
          attempt_id?: string
          borderline?: boolean
          created_at?: string
          id?: string
          item_id?: string
          marking_started_at?: string | null
          marks_awarded?: number | null
          pupil_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_answers_approved_by_fkey"
            columns: ["approved_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "admin_exam_sittings"
            referencedColumns: ["exam_attempt_id"]
          },
          {
            foreignKeyName: "exam_answers_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "exam_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_answers_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "exam_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_answers_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "exam_answers_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_attempts: {
        Row: {
          auto_submitted: boolean
          created_at: string
          duration_seconds: number
          id: string
          item_order: string[] | null
          max_score: number | null
          paper_id: string
          pupil_id: string
          repeat_paper: boolean
          reservation_id: string | null
          score: number | null
          started_at: string
          started_offline: boolean
          status: Database["public"]["Enums"]["exam_attempt_status"]
          submitted_at: string | null
        }
        ComputedFields: never
        Insert: {
          auto_submitted?: boolean
          created_at?: string
          duration_seconds?: number
          id?: string
          item_order?: string[] | null
          max_score?: number | null
          paper_id: string
          pupil_id: string
          repeat_paper?: boolean
          reservation_id?: string | null
          score?: number | null
          started_at?: string
          started_offline?: boolean
          status?: Database["public"]["Enums"]["exam_attempt_status"]
          submitted_at?: string | null
        }
        Update: {
          auto_submitted?: boolean
          created_at?: string
          duration_seconds?: number
          id?: string
          item_order?: string[] | null
          max_score?: number | null
          paper_id?: string
          pupil_id?: string
          repeat_paper?: boolean
          reservation_id?: string | null
          score?: number | null
          started_at?: string
          started_offline?: boolean
          status?: Database["public"]["Enums"]["exam_attempt_status"]
          submitted_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_attempts_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempts_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "exam_attempts_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_attempts_reservation_fk"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "exam_reservations"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_item_keys: {
        Row: {
          correct_option: number | null
          item_id: string
          scheme_points: Json | null
          suggested_answer: string
        }
        ComputedFields: never
        Insert: {
          correct_option?: number | null
          item_id: string
          scheme_points?: Json | null
          suggested_answer?: string
        }
        Update: {
          correct_option?: number | null
          item_id?: string
          scheme_points?: Json | null
          suggested_answer?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_item_keys_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: true
            referencedRelation: "exam_items"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_items: {
        Row: {
          created_at: string
          id: string
          kind: Database["public"]["Enums"]["exam_item_kind"]
          marks: number
          options: Json | null
          paper_id: string
          question: string
          segment_id: string | null
          sort_order: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          kind: Database["public"]["Enums"]["exam_item_kind"]
          marks: number
          options?: Json | null
          paper_id: string
          question: string
          segment_id?: string | null
          sort_order: number
        }
        Update: {
          created_at?: string
          id?: string
          kind?: Database["public"]["Enums"]["exam_item_kind"]
          marks?: number
          options?: Json | null
          paper_id?: string
          question?: string
          segment_id?: string | null
          sort_order?: number
        }
        Relationships: [
          {
            foreignKeyName: "exam_items_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_items_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "admin_stall_counts"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "exam_items_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_papers: {
        Row: {
          created_at: string
          duration_minutes: number
          id: string
          label: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          duration_minutes: number
          id?: string
          label: string
          topic_id: string
        }
        Update: {
          created_at?: string
          duration_minutes?: number
          id?: string
          label?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "exam_papers_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "exam_papers_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "exam_papers_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_reservations: {
        Row: {
          id: string
          item_order: string[] | null
          paper_id: string
          pupil_id: string
          repeat_paper: boolean
          reserved_at: string
          topic_id: string
          used_at: string | null
          voided_at: string | null
        }
        ComputedFields: never
        Insert: {
          id?: string
          item_order?: string[] | null
          paper_id: string
          pupil_id: string
          repeat_paper?: boolean
          reserved_at?: string
          topic_id: string
          used_at?: string | null
          voided_at?: string | null
        }
        Update: {
          id?: string
          item_order?: string[] | null
          paper_id?: string
          pupil_id?: string
          repeat_paper?: boolean
          reserved_at?: string
          topic_id?: string
          used_at?: string | null
          voided_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_reservations_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_reservations_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "exam_reservations_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_reservations_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "exam_reservations_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "exam_reservations_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      exam_unsaved_papers: {
        Row: {
          answers: NonNullable<Json>
          created_at: string
          flag_id: string | null
          handed_in_at: string | null
          id: string
          paper_id: string | null
          pupil_id: string
          reservation_id: string | null
          started_at: string
          topic_id: string | null
        }
        ComputedFields: never
        Insert: {
          answers: NonNullable<Json>
          created_at?: string
          flag_id?: string | null
          handed_in_at?: string | null
          id: string
          paper_id?: string | null
          pupil_id: string
          reservation_id?: string | null
          started_at: string
          topic_id?: string | null
        }
        Update: {
          answers?: NonNullable<Json>
          created_at?: string
          flag_id?: string | null
          handed_in_at?: string | null
          id?: string
          paper_id?: string | null
          pupil_id?: string
          reservation_id?: string | null
          started_at?: string
          topic_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "exam_unsaved_papers_flag_id_fkey"
            columns: ["flag_id"]
            isOneToOne: false
            referencedRelation: "flags"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_unsaved_papers_paper_id_fkey"
            columns: ["paper_id"]
            isOneToOne: false
            referencedRelation: "exam_papers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_unsaved_papers_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "exam_unsaved_papers_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_unsaved_papers_reservation_id_fkey"
            columns: ["reservation_id"]
            isOneToOne: false
            referencedRelation: "exam_reservations"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_unsaved_papers_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "exam_unsaved_papers_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "exam_unsaved_papers_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      flags: {
        Row: {
          admin_action: Database["public"]["Enums"]["flag_action"] | null
          admin_note: string | null
          attempt_id: string | null
          cleared_at: string | null
          created_at: string
          decided_at: string | null
          decided_by: string | null
          exam_answer_id: string | null
          id: string
          kind: Database["public"]["Enums"]["flag_kind"]
          note: string | null
          pupil_id: string
          segment_id: string | null
        }
        ComputedFields: never
        Insert: {
          admin_action?: Database["public"]["Enums"]["flag_action"] | null
          admin_note?: string | null
          attempt_id?: string | null
          cleared_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          exam_answer_id?: string | null
          id?: string
          kind: Database["public"]["Enums"]["flag_kind"]
          note?: string | null
          pupil_id: string
          segment_id?: string | null
        }
        Update: {
          admin_action?: Database["public"]["Enums"]["flag_action"] | null
          admin_note?: string | null
          attempt_id?: string | null
          cleared_at?: string | null
          created_at?: string
          decided_at?: string | null
          decided_by?: string | null
          exam_answer_id?: string | null
          id?: string
          kind?: Database["public"]["Enums"]["flag_kind"]
          note?: string | null
          pupil_id?: string
          segment_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "flags_attempt_id_fkey"
            columns: ["attempt_id"]
            isOneToOne: false
            referencedRelation: "attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flags_decided_by_fkey"
            columns: ["decided_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flags_exam_answer_id_fkey"
            columns: ["exam_answer_id"]
            isOneToOne: false
            referencedRelation: "exam_answers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flags_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "flags_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "flags_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "admin_stall_counts"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "flags_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      mastery: {
        Row: {
          achieved_at: string | null
          exam_attempt_id: string | null
          exam_score: number | null
          id: string
          missed_segment_ids: string[]
          pupil_id: string
          recheck_done_at: string | null
          recheck_due_at: string | null
          recheck_result: Database["public"]["Enums"]["recheck_result"] | null
          status: Database["public"]["Enums"]["mastery_status"]
          topic_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          achieved_at?: string | null
          exam_attempt_id?: string | null
          exam_score?: number | null
          id?: string
          missed_segment_ids?: string[]
          pupil_id: string
          recheck_done_at?: string | null
          recheck_due_at?: string | null
          recheck_result?: Database["public"]["Enums"]["recheck_result"] | null
          status: Database["public"]["Enums"]["mastery_status"]
          topic_id: string
          updated_at?: string
        }
        Update: {
          achieved_at?: string | null
          exam_attempt_id?: string | null
          exam_score?: number | null
          id?: string
          missed_segment_ids?: string[]
          pupil_id?: string
          recheck_done_at?: string | null
          recheck_due_at?: string | null
          recheck_result?: Database["public"]["Enums"]["recheck_result"] | null
          status?: Database["public"]["Enums"]["mastery_status"]
          topic_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "mastery_exam_attempt_id_fkey"
            columns: ["exam_attempt_id"]
            isOneToOne: false
            referencedRelation: "admin_exam_sittings"
            referencedColumns: ["exam_attempt_id"]
          },
          {
            foreignKeyName: "mastery_exam_attempt_id_fkey"
            columns: ["exam_attempt_id"]
            isOneToOne: false
            referencedRelation: "exam_attempts"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastery_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "mastery_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "mastery_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "mastery_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "mastery_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      overview_responses: {
        Row: {
          ai_result: Json | null
          client_created_at: string | null
          confusing_text: string | null
          created_at: string
          id: string
          pupil_id: string
          skipped: boolean
          summary_text: string | null
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          ai_result?: Json | null
          client_created_at?: string | null
          confusing_text?: string | null
          created_at?: string
          id?: string
          pupil_id: string
          skipped?: boolean
          summary_text?: string | null
          topic_id: string
        }
        Update: {
          ai_result?: Json | null
          client_created_at?: string | null
          confusing_text?: string | null
          created_at?: string
          id?: string
          pupil_id?: string
          skipped?: boolean
          summary_text?: string | null
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "overview_responses_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "overview_responses_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "overview_responses_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "overview_responses_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "overview_responses_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          interests: string[]
          onboarded_at: string | null
          onboarding: NonNullable<Json>
          overview_confusions: string[]
          overview_interests: string[]
          overview_keywords: string[]
          playful_choices: NonNullable<Json>
          pupil_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          interests?: string[]
          onboarded_at?: string | null
          onboarding?: NonNullable<Json>
          overview_confusions?: string[]
          overview_interests?: string[]
          overview_keywords?: string[]
          playful_choices?: NonNullable<Json>
          pupil_id: string
          updated_at?: string
        }
        Update: {
          interests?: string[]
          onboarded_at?: string | null
          onboarding?: NonNullable<Json>
          overview_confusions?: string[]
          overview_interests?: string[]
          overview_keywords?: string[]
          playful_choices?: NonNullable<Json>
          pupil_id?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "profiles_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: true
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "profiles_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: true
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
        ]
      }
      pupils: {
        Row: {
          ai_notice_seen_at: string | null
          class_id: string | null
          class_level: string
          code: string
          created_at: string
          display_name: string
          failed_pin_count: number
          id: string
          locked_until: string | null
          pin_hash: string | null
          school_given: string | null
          school_id: string | null
          signed_up_by: Database["public"]["Enums"]["pupil_source"]
          status: Database["public"]["Enums"]["pupil_status"]
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          ai_notice_seen_at?: string | null
          class_id?: string | null
          class_level?: string
          code: string
          created_at?: string
          display_name: string
          failed_pin_count?: number
          id?: string
          locked_until?: string | null
          pin_hash?: string | null
          school_given?: string | null
          school_id?: string | null
          signed_up_by: Database["public"]["Enums"]["pupil_source"]
          status?: Database["public"]["Enums"]["pupil_status"]
          user_id?: string | null
        }
        Update: {
          ai_notice_seen_at?: string | null
          class_id?: string | null
          class_level?: string
          code?: string
          created_at?: string
          display_name?: string
          failed_pin_count?: number
          id?: string
          locked_until?: string | null
          pin_hash?: string | null
          school_given?: string | null
          school_id?: string | null
          signed_up_by?: Database["public"]["Enums"]["pupil_source"]
          status?: Database["public"]["Enums"]["pupil_status"]
          user_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "pupils_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "pupils_school_id_fkey"
            columns: ["school_id"]
            isOneToOne: false
            referencedRelation: "schools"
            referencedColumns: ["id"]
          },
        ]
      }
      recheck_answers: {
        Row: {
          ai_fallback: boolean
          answer: string
          answer_verdict: Database["public"]["Enums"]["ai_verdict"] | null
          client_created_at: string
          created_at: string
          due_at: string
          id: string
          input_mode: Database["public"]["Enums"]["input_mode"]
          mastery_id: string
          misconception_codes: string[]
          pupil_id: string
          read_back: string | null
          read_back_confirmed: boolean | null
          reason: string
          reason_input_mode: Database["public"]["Enums"]["input_mode"]
          reasoning_verdict: Database["public"]["Enums"]["ai_verdict"] | null
          recheck_item_id: string
          segment_id: string
          sure: boolean
          tap_answer: string | null
          tap_reason: string | null
          time_taken_ms: number
        }
        ComputedFields: never
        Insert: {
          ai_fallback?: boolean
          answer: string
          answer_verdict?: Database["public"]["Enums"]["ai_verdict"] | null
          client_created_at: string
          created_at?: string
          due_at: string
          id: string
          input_mode: Database["public"]["Enums"]["input_mode"]
          mastery_id: string
          misconception_codes?: string[]
          pupil_id: string
          read_back?: string | null
          read_back_confirmed?: boolean | null
          reason: string
          reason_input_mode: Database["public"]["Enums"]["input_mode"]
          reasoning_verdict?: Database["public"]["Enums"]["ai_verdict"] | null
          recheck_item_id: string
          segment_id: string
          sure: boolean
          tap_answer?: string | null
          tap_reason?: string | null
          time_taken_ms: number
        }
        Update: {
          ai_fallback?: boolean
          answer?: string
          answer_verdict?: Database["public"]["Enums"]["ai_verdict"] | null
          client_created_at?: string
          created_at?: string
          due_at?: string
          id?: string
          input_mode?: Database["public"]["Enums"]["input_mode"]
          mastery_id?: string
          misconception_codes?: string[]
          pupil_id?: string
          read_back?: string | null
          read_back_confirmed?: boolean | null
          reason?: string
          reason_input_mode?: Database["public"]["Enums"]["input_mode"]
          reasoning_verdict?: Database["public"]["Enums"]["ai_verdict"] | null
          recheck_item_id?: string
          segment_id?: string
          sure?: boolean
          tap_answer?: string | null
          tap_reason?: string | null
          time_taken_ms?: number
        }
        Relationships: [
          {
            foreignKeyName: "recheck_answers_mastery_id_fkey"
            columns: ["mastery_id"]
            isOneToOne: false
            referencedRelation: "mastery"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recheck_answers_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "recheck_answers_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recheck_answers_recheck_item_id_fkey"
            columns: ["recheck_item_id"]
            isOneToOne: false
            referencedRelation: "recheck_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recheck_answers_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "admin_stall_counts"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "recheck_answers_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      recheck_items: {
        Row: {
          accepted_answers: string[]
          created_at: string
          id: string
          question: string
          reason_options: NonNullable<Json>
          reference_reasoning: string
          segment_id: string
          sort_order: number
          tap_options: NonNullable<Json>
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          accepted_answers?: string[]
          created_at?: string
          id?: string
          question: string
          reason_options?: NonNullable<Json>
          reference_reasoning?: string
          segment_id: string
          sort_order: number
          tap_options?: NonNullable<Json>
          topic_id: string
        }
        Update: {
          accepted_answers?: string[]
          created_at?: string
          id?: string
          question?: string
          reason_options?: NonNullable<Json>
          reference_reasoning?: string
          segment_id?: string
          sort_order?: number
          tap_options?: NonNullable<Json>
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "recheck_items_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "admin_stall_counts"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "recheck_items_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "recheck_items_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "recheck_items_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "recheck_items_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      safeguarding_alerts: {
        Row: {
          claimed_at: string | null
          created_at: string
          failures: NonNullable<Json>
          flag_id: string
          id: string
          last_error: string | null
          next_try_at: string
          sent_at: string | null
          status: string
          tries: number
        }
        ComputedFields: never
        Insert: {
          claimed_at?: string | null
          created_at?: string
          failures?: NonNullable<Json>
          flag_id: string
          id?: string
          last_error?: string | null
          next_try_at?: string
          sent_at?: string | null
          status?: string
          tries?: number
        }
        Update: {
          claimed_at?: string | null
          created_at?: string
          failures?: NonNullable<Json>
          flag_id?: string
          id?: string
          last_error?: string | null
          next_try_at?: string
          sent_at?: string | null
          status?: string
          tries?: number
        }
        Relationships: [
          {
            foreignKeyName: "safeguarding_alerts_flag_id_fkey"
            columns: ["flag_id"]
            isOneToOne: true
            referencedRelation: "flags"
            referencedColumns: ["id"]
          },
        ]
      }
      schools: {
        Row: {
          added_by: string | null
          created_at: string
          district: string | null
          id: string
          name: string
          region: string | null
        }
        ComputedFields: never
        Insert: {
          added_by?: string | null
          created_at?: string
          district?: string | null
          id?: string
          name: string
          region?: string | null
        }
        Update: {
          added_by?: string | null
          created_at?: string
          district?: string | null
          id?: string
          name?: string
          region?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "schools_added_by_fkey"
            columns: ["added_by"]
            isOneToOne: false
            referencedRelation: "staff"
            referencedColumns: ["id"]
          },
        ]
      }
      segment_status: {
        Row: {
          pupil_id: string
          round: number
          round_done: boolean
          segment_id: string
          status: Database["public"]["Enums"]["segment_state"]
          tries_used: number
          updated_at: string
          versions_seen: string[]
        }
        ComputedFields: never
        Insert: {
          pupil_id: string
          round?: number
          round_done?: boolean
          segment_id: string
          status?: Database["public"]["Enums"]["segment_state"]
          tries_used?: number
          updated_at?: string
          versions_seen?: string[]
        }
        Update: {
          pupil_id?: string
          round?: number
          round_done?: boolean
          segment_id?: string
          status?: Database["public"]["Enums"]["segment_state"]
          tries_used?: number
          updated_at?: string
          versions_seen?: string[]
        }
        Relationships: [
          {
            foreignKeyName: "segment_status_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "segment_status_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segment_status_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "admin_stall_counts"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "segment_status_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      segments: {
        Row: {
          code: string
          created_at: string
          id: string
          misconceptions: NonNullable<Json>
          objective: string
          reference_meaning: string
          sort_order: number
          title: string
          topic_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          misconceptions?: NonNullable<Json>
          objective?: string
          reference_meaning?: string
          sort_order: number
          title: string
          topic_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          misconceptions?: NonNullable<Json>
          objective?: string
          reference_meaning?: string
          sort_order?: number
          title?: string
          topic_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "segments_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "segments_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "segments_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      signin_rate: {
        Row: {
          hits: number
          key: string
          minute: string
        }
        ComputedFields: never
        Insert: {
          hits?: number
          key: string
          minute: string
        }
        Update: {
          hits?: number
          key?: string
          minute?: string
        }
        Relationships: []
      }
      staff: {
        Row: {
          can_read_flags: boolean
          created_at: string
          display_name: string
          id: string
          role: Database["public"]["Enums"]["staff_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          can_read_flags?: boolean
          created_at?: string
          display_name: string
          id?: string
          role: Database["public"]["Enums"]["staff_role"]
          user_id: string
        }
        Update: {
          can_read_flags?: boolean
          created_at?: string
          display_name?: string
          id?: string
          role?: Database["public"]["Enums"]["staff_role"]
          user_id?: string
        }
        Relationships: []
      }
      topics: {
        Row: {
          class_level: string
          code: string
          content_version: string | null
          created_at: string
          id: string
          prerequisites: string[]
          subject: string
          title: string
        }
        ComputedFields: never
        Insert: {
          class_level: string
          code: string
          content_version?: string | null
          created_at?: string
          id?: string
          prerequisites?: string[]
          subject: string
          title: string
        }
        Update: {
          class_level?: string
          code?: string
          content_version?: string | null
          created_at?: string
          id?: string
          prerequisites?: string[]
          subject?: string
          title?: string
        }
        Relationships: []
      }
      video_versions: {
        Row: {
          board_colour: string
          captions_url: string | null
          created_at: string
          duration_seconds: number
          example_world: string
          id: string
          interest_tags: string[]
          label: string
          misconception_tags: string[]
          poster_url: string | null
          segment_id: string
          url_1080: string | null
          url_360: string
          url_480: string
          url_720: string | null
        }
        ComputedFields: never
        Insert: {
          board_colour?: string
          captions_url?: string | null
          created_at?: string
          duration_seconds: number
          example_world?: string
          id?: string
          interest_tags?: string[]
          label: string
          misconception_tags?: string[]
          poster_url?: string | null
          segment_id: string
          url_1080?: string | null
          url_360: string
          url_480: string
          url_720?: string | null
        }
        Update: {
          board_colour?: string
          captions_url?: string | null
          created_at?: string
          duration_seconds?: number
          example_world?: string
          id?: string
          interest_tags?: string[]
          label?: string
          misconception_tags?: string[]
          poster_url?: string | null
          segment_id?: string
          url_1080?: string | null
          url_360?: string
          url_480?: string
          url_720?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "video_versions_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "admin_stall_counts"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "video_versions_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: false
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
      worked_examples: {
        Row: {
          body: string
          created_at: string
          id: string
          image_url: string | null
          segment_id: string
        }
        ComputedFields: never
        Insert: {
          body: string
          created_at?: string
          id?: string
          image_url?: string | null
          segment_id: string
        }
        Update: {
          body?: string
          created_at?: string
          id?: string
          image_url?: string | null
          segment_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "worked_examples_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: true
            referencedRelation: "admin_stall_counts"
            referencedColumns: ["segment_id"]
          },
          {
            foreignKeyName: "worked_examples_segment_id_fkey"
            columns: ["segment_id"]
            isOneToOne: true
            referencedRelation: "segments"
            referencedColumns: ["id"]
          },
        ]
      }
    }
    Views: {
      admin_exam_sittings: {
        Row: {
          exam_attempt_id: string | null
          final: boolean | null
          paper: string | null
          percent: number | null
          pupil_id: string | null
          submitted_at: string | null
          topic_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "exam_attempts_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["pupil_id"]
          },
          {
            foreignKeyName: "exam_attempts_pupil_id_fkey"
            columns: ["pupil_id"]
            isOneToOne: false
            referencedRelation: "pupils"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "exam_papers_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "exam_papers_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "exam_papers_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_pilot_measures: {
        Row: {
          checks_agreed: number | null
          checks_decided: number | null
          class_id: string | null
          class_name: string | null
          onboarded: number | null
          onboarding_to_exam: number | null
          paper_a_mean: number | null
          paper_a_pupils: number | null
          parts_started: number | null
          parts_within_3: number | null
          pupils: number | null
          recheck_mean_sound: number | null
          recheck_passed: number | null
          recheck_pupils: number | null
          theory_approved: number | null
          theory_unchanged: number | null
          topic_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pupils_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_progress: {
        Row: {
          best_paper: string | null
          best_percent: number | null
          class_id: string | null
          class_name: string | null
          display_name: string | null
          last_active: string | null
          latest_final: boolean | null
          latest_paper: string | null
          latest_percent: number | null
          mastery_status: string | null
          onboarded: boolean | null
          overview_done: boolean | null
          pupil_id: string | null
          recheck_answered: number | null
          recheck_due_at: string | null
          recheck_result: string | null
          recheck_sound: number | null
          segments: Json | null
          topic_code: string | null
          topic_id: string | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pupils_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
        ]
      }
      admin_stall_counts: {
        Row: {
          class_id: string | null
          class_name: string | null
          ended_sound: number | null
          pupils_complete: number | null
          pupils_moved_on: number | null
          pupils_started: number | null
          pupils_still_moved_on: number | null
          segment_code: string | null
          segment_id: string | null
          sort_order: number | null
          topic_id: string | null
          wrong_reason_retries: number | null
        }
        ComputedFields: never
        Relationships: [
          {
            foreignKeyName: "pupils_class_id_fkey"
            columns: ["class_id"]
            isOneToOne: false
            referencedRelation: "classes"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "segments_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_pilot_measures"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "segments_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "admin_progress"
            referencedColumns: ["topic_id"]
          },
          {
            foreignKeyName: "segments_topic_id_fkey"
            columns: ["topic_id"]
            isOneToOne: false
            referencedRelation: "topics"
            referencedColumns: ["id"]
          },
        ]
      }
      ai_usage_daily: {
        Row: {
          avg_latency_ms: number | null
          calls: number | null
          day: string | null
          failures: number | null
          job: string | null
          pupils_at_cap: number | null
        }
        ComputedFields: never
        Relationships: []
      }
    }
    Functions: {
      admin_decide_flag: {
        Args: {
          p_action: Database["public"]["Enums"]["flag_action"]
          p_flag_id: string
          p_note: string
        }
        Returns: boolean
      }
      admin_flag_list: { Args: Record<PropertyKey, never>; Returns: Json }
      admin_pin_states: {
        Args: { p_class_id: string }
        Returns: {
          has_pin: boolean
          locked_until: string
          pupil_id: string
        }[]
      }
      admin_reset_pin: { Args: { p_pupil_id: string }; Returns: boolean }
      admin_review_theory: {
        Args: { p_answer_id: string; p_points: number[] }
        Returns: Json
      }
      admin_unlock_code: { Args: { p_pupil_id: string }; Returns: boolean }
      ai_input_text: { Args: { p_input: Json }; Returns: Json }
      alert_cron_secret_ok: { Args: { p_secret: string }; Returns: boolean }
      approve_exam_mark: {
        Args: { p_answer_id: string; p_marks: number }
        Returns: Json
      }
      can_answer_exam_item: {
        Args: { p_attempt_id: string; p_item_id: string }
        Returns: boolean
      }
      check_pupil_pin: {
        Args: { p_pin: string; p_pupil_id: string }
        Returns: {
          failed_count: number
          ok: boolean
        }[]
      }
      claim_offline_exam: {
        Args: {
          p_attempt_id: string
          p_reservation_id: string
          p_started_at: string
        }
        Returns: Json
      }
      claim_safeguarding_alerts: {
        Args: { p_limit: number }
        Returns: {
          alert_id: string
          class_name: string
          flagged_at: string
          tries: number
        }[]
      }
      claim_theory_answers: {
        Args: { p_attempt_id: string }
        Returns: {
          answer: string
          answer_id: string
          item_id: string
          marks: number
          pupil_id: string
          question: string
          scheme_points: Json
          sort_order: number
        }[]
      }
      current_pupil_class_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_pupil_id: { Args: Record<PropertyKey, never>; Returns: string }
      current_pupil_school_id: {
        Args: Record<PropertyKey, never>
        Returns: string
      }
      current_staff_id: { Args: Record<PropertyKey, never>; Returns: string }
      decide_mastery: { Args: { p_attempt_id: string }; Returns: Json }
      dev_make_recheck_due: { Args: { p_pupil_id: string }; Returns: number }
      exam_item_place: {
        Args: { p_item: string; p_order: string[]; p_sort: number }
        Returns: number
      }
      exam_marking_status: { Args: { p_attempt_id: string }; Returns: Json }
      exam_open_for: {
        Args: { p_pupil: string; p_topic: string }
        Returns: boolean
      }
      exam_outline: { Args: { p_topic_code: string }; Returns: Json }
      exam_result_items: {
        Args: { p_attempt_id: string }
        Returns: {
          answer: string
          answer_option: number
          awarded: number
          correct_option: number
          item_id: string
          kind: Database["public"]["Enums"]["exam_item_kind"]
          marks: number
          notes: Json
          number: number
          options: Json
          question: string
          segment_code: string
          status: string
          suggested: string
        }[]
      }
      exam_revision_segments: {
        Args: Record<PropertyKey, never>
        Returns: {
          segment_code: string
          topic_code: string
        }[]
      }
      exam_sittings_done: {
        Args: { p_pupil: string; p_topic: string }
        Returns: number
      }
      exam_weak_segments: { Args: { p_attempt_id: string }; Returns: string[] }
      finish_ai_call: {
        Args: {
          p_call_id: number
          p_latency_ms: number
          p_model: string
          p_ok: boolean
          p_output: Json
        }
        Returns: boolean
      }
      finish_recheck: {
        Args: {
          p_due_at: string
          p_mastery_id: string
          p_missed_segment_codes: string[]
          p_passed: boolean
        }
        Returns: boolean
      }
      get_exam_items: {
        Args: { p_attempt_id: string }
        Returns: {
          id: string
          kind: Database["public"]["Enums"]["exam_item_kind"]
          marks: number
          options: Json
          question: string
          sort_order: number
        }[]
      }
      get_exam_results: { Args: { p_attempt_id: string }; Returns: Json }
      get_exam_review: {
        Args: { p_attempt_id: string }
        Returns: {
          correct_option: number
          item_id: string
          scheme_points: Json
          suggested_answer: string
        }[]
      }
      get_recheck_items: {
        Args: { p_topic_code: string }
        Returns: {
          id: string
          question: string
          reason_options: Json
          reference_reasoning: string
          segment_code: string
          sort_order: number
          tap_correct: boolean[]
          tap_options: Json
        }[]
      }
      handwriting_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      has_consent: { Args: { p_pupil_id: string }; Returns: boolean }
      is_admin: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_signed_in_user: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_staff: { Args: Record<PropertyKey, never>; Returns: boolean }
      is_teacher_of: { Args: { p_class_id: string }; Returns: boolean }
      is_teacher_of_pupil: { Args: { p_pupil_id: string }; Returns: boolean }
      kick_safeguarding_alerts: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      kick_theory_marking: {
        Args: Record<PropertyKey, never>
        Returns: undefined
      }
      latest_exam_attempt: { Args: { p_topic_code: string }; Returns: string }
      link_pupil_user: {
        Args: { p_pupil_id: string; p_user_id: string }
        Returns: boolean
      }
      lock_pupil: {
        Args: { p_pupil_id: string; p_until: string }
        Returns: undefined
      }
      mastery_threshold: { Args: Record<PropertyKey, never>; Returns: number }
      public_signup_enabled: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      pupil_signin_lookup: {
        Args: { p_code: string }
        Returns: {
          has_pin: boolean
          locked_until: string
          pupil_id: string
          status: Database["public"]["Enums"]["pupil_status"]
          user_id: string
        }[]
      }
      recheck_due: {
        Args: Record<PropertyKey, never>
        Returns: {
          due_at: string
          title: string
          topic_code: string
        }[]
      }
      recheck_due_at: { Args: { p_at: string }; Returns: string }
      recheck_tap_correct: {
        Args: { p_accepted: string[]; p_options: Json }
        Returns: boolean[]
      }
      recompute_exam_total: { Args: { p_attempt_id: string }; Returns: Json }
      record_safeguarding_alert: {
        Args: {
          p_alert_id: string
          p_error: string
          p_next_try_at: string
          p_status: string
        }
        Returns: boolean
      }
      report_unsaved_exam: {
        Args: {
          p_answers: Json
          p_client_id: string
          p_handed_in_at: string
          p_reservation_id: string
          p_started_at: string
        }
        Returns: Json
      }
      reserve_ai_call: {
        Args: {
          p_input: Json
          p_job: Database["public"]["Enums"]["ai_job"]
          p_model: string
          p_pupil_cap: number
          p_pupil_id: string
        }
        Returns: Json
      }
      reserve_exam_paper: { Args: { p_topic_code: string }; Returns: Json }
      save_exam_answer: {
        Args: {
          p_answer: string
          p_attempt_id: string
          p_item_id: string
          p_option: number
        }
        Returns: boolean
      }
      save_theory_mark: {
        Args: {
          p_answer_id: string
          p_borderline: boolean
          p_marks: number
          p_notes: Json
          p_safeguarding: boolean
        }
        Returns: Json
      }
      segments_worked_on: {
        Args: { p_from: string; p_pupil: string; p_to: string; p_topic: string }
        Returns: string[]
      }
      server_time: { Args: Record<PropertyKey, never>; Returns: string }
      set_pupil_pin: {
        Args: { p_pin: string; p_pupil_id: string }
        Returns: boolean
      }
      signin_rate_hit: {
        Args: { p_key: string; p_limit: number; p_minute: string }
        Returns: boolean
      }
      start_exam: { Args: { p_topic_code: string }; Returns: Json }
      start_segment_round: {
        Args: { p_round: number; p_segment_id: string }
        Returns: number
      }
      tap_correct: {
        Args: {
          item: Omit<
            Database["public"]["Tables"]["check_items"]["Row"],
            Database["public"]["Tables"]["check_items"]["ComputedFields"]
          >
        }
        Returns: boolean[]
      }
      teacher_may_read_flags: {
        Args: Record<PropertyKey, never>
        Returns: boolean
      }
      theory_marking_due: {
        Args: { p_limit: number }
        Returns: {
          attempt_id: string
        }[]
      }
    }
    Enums: {
      ai_job:
        | "overview"
        | "check"
        | "mark_theory"
        | "read_handwriting"
        | "cap_reached"
      ai_verdict: "yes" | "no" | "unsure"
      consent_method: "paper" | "in_app"
      exam_attempt_status: "in_progress" | "submitted" | "marked"
      exam_item_kind: "objective" | "theory"
      flag_action:
        | "content_fix"
        | "human_help"
        | "handled"
        | "agree"
        | "disagree"
      flag_kind: "stalled" | "borderline" | "safeguarding" | "exam_unsaved"
      input_mode: "typed" | "tap" | "handwriting"
      mastery_status: "achieved" | "confirmed" | "revision"
      pupil_source: "self" | "admin"
      pupil_status: "active" | "suspended"
      recheck_result: "pass" | "miss"
      segment_state: "not_started" | "in_progress" | "complete" | "moved_on"
      staff_role: "admin" | "teacher"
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
      ai_job: [
        "overview",
        "check",
        "mark_theory",
        "read_handwriting",
        "cap_reached",
      ],
      ai_verdict: ["yes", "no", "unsure"],
      consent_method: ["paper", "in_app"],
      exam_attempt_status: ["in_progress", "submitted", "marked"],
      exam_item_kind: ["objective", "theory"],
      flag_action: [
        "content_fix",
        "human_help",
        "handled",
        "agree",
        "disagree",
      ],
      flag_kind: ["stalled", "borderline", "safeguarding", "exam_unsaved"],
      input_mode: ["typed", "tap", "handwriting"],
      mastery_status: ["achieved", "confirmed", "revision"],
      pupil_source: ["self", "admin"],
      pupil_status: ["active", "suspended"],
      recheck_result: ["pass", "miss"],
      segment_state: ["not_started", "in_progress", "complete", "moved_on"],
      staff_role: ["admin", "teacher"],
    },
  },
} as const
