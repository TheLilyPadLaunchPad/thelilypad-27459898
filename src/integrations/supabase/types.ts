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
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      admin_audit_logs: {
        Row: {
          action: string
          admin_id: string
          after: Json | null
          before: Json | null
          created_at: string
          id: string
          metadata: Json | null
          reason: string | null
          source: string
          target_user_id: string | null
        }
        ComputedFields: never
        Insert: {
          action: string
          admin_id: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          metadata?: Json | null
          reason?: string | null
          source?: string
          target_user_id?: string | null
        }
        Update: {
          action?: string
          admin_id?: string
          after?: Json | null
          before?: Json | null
          created_at?: string
          id?: string
          metadata?: Json | null
          reason?: string | null
          source?: string
          target_user_id?: string | null
        }
        Relationships: []
      }
      allowlist_entries: {
        Row: {
          collection_id: string
          created_at: string
          created_by: string
          id: string
          max_mint: number | null
          notes: string | null
          phase_name: string
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          created_at?: string
          created_by: string
          id?: string
          max_mint?: number | null
          notes?: string | null
          phase_name: string
          wallet_address: string
        }
        Update: {
          collection_id?: string
          created_at?: string
          created_by?: string
          id?: string
          max_mint?: number | null
          notes?: string | null
          phase_name?: string
          wallet_address?: string
        }
        Relationships: []
      }
      app_settings: {
        Row: {
          id: string
          is_mock_mode_enabled: boolean
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          id: string
          is_mock_mode_enabled?: boolean
          updated_at?: string
        }
        Update: {
          id?: string
          is_mock_mode_enabled?: boolean
          updated_at?: string
        }
        Relationships: []
      }
      banned_users: {
        Row: {
          banned_at: string
          banned_by: string | null
          expires_at: string | null
          id: string
          reason: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          banned_at?: string
          banned_by?: string | null
          expires_at?: string | null
          id?: string
          reason?: string | null
          user_id: string
        }
        Update: {
          banned_at?: string
          banned_by?: string | null
          expires_at?: string | null
          id?: string
          reason?: string | null
          user_id?: string
        }
        Relationships: []
      }
      blocked_patterns: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          is_active: boolean
          pattern: string
          pattern_type: string
          reason: Database["public"]["Enums"]["moderation_reason"]
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          pattern: string
          pattern_type?: string
          reason?: Database["public"]["Enums"]["moderation_reason"]
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          is_active?: boolean
          pattern?: string
          pattern_type?: string
          reason?: Database["public"]["Enums"]["moderation_reason"]
        }
        Relationships: []
      }
      buyback_events: {
        Row: {
          attempts: number
          chain: string | null
          confirmed_at: string | null
          error: string | null
          executed_at: string
          id: string
          idempotency_key: string | null
          mon_spent: number | null
          program_id: string | null
          requested_by: string | null
          scheduled_for: string
          started_at: string | null
          status: string
          token_address: string | null
          tokens_bought: number
          trigger_volume: number | null
          tx_hash: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number
          chain?: string | null
          confirmed_at?: string | null
          error?: string | null
          executed_at?: string
          id?: string
          idempotency_key?: string | null
          mon_spent?: number | null
          program_id?: string | null
          requested_by?: string | null
          scheduled_for?: string
          started_at?: string | null
          status?: string
          token_address?: string | null
          tokens_bought?: number
          trigger_volume?: number | null
          tx_hash?: string | null
        }
        Update: {
          attempts?: number
          chain?: string | null
          confirmed_at?: string | null
          error?: string | null
          executed_at?: string
          id?: string
          idempotency_key?: string | null
          mon_spent?: number | null
          program_id?: string | null
          requested_by?: string | null
          scheduled_for?: string
          started_at?: string | null
          status?: string
          token_address?: string | null
          tokens_bought?: number
          trigger_volume?: number | null
          tx_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyback_events_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "buyback_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      buyback_pool: {
        Row: {
          accumulated_volume: number
          buyback_threshold: number
          id: string
          last_buyback_at: string | null
          pool_balance: number
          total_buybacks_executed: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          accumulated_volume?: number
          buyback_threshold?: number
          id?: string
          last_buyback_at?: string | null
          pool_balance?: number
          total_buybacks_executed?: number
          updated_at?: string
        }
        Update: {
          accumulated_volume?: number
          buyback_threshold?: number
          id?: string
          last_buyback_at?: string | null
          pool_balance?: number
          total_buybacks_executed?: number
          updated_at?: string
        }
        Relationships: []
      }
      buyback_program_collections: {
        Row: {
          added_at: string
          added_by: string
          collection_id: string
          id: string
          is_active: boolean
          notified_creator: boolean
          reason: string | null
        }
        ComputedFields: never
        Insert: {
          added_at?: string
          added_by: string
          collection_id: string
          id?: string
          is_active?: boolean
          notified_creator?: boolean
          reason?: string | null
        }
        Update: {
          added_at?: string
          added_by?: string
          collection_id?: string
          id?: string
          is_active?: boolean
          notified_creator?: boolean
          reason?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyback_program_collections_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: true
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      buyback_programs: {
        Row: {
          chain: string
          created_at: string
          dex: string
          enabled: boolean
          id: string
          last_run_at: string | null
          max_notional_per_run: number
          min_interval_minutes: number
          min_pool_balance: number
          name: string
          network: string
          router_address: string | null
          slippage_bps: number
          token_mint: string
          updated_at: string
          wmon_address: string | null
        }
        ComputedFields: never
        Insert: {
          chain: string
          created_at?: string
          dex?: string
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          max_notional_per_run?: number
          min_interval_minutes?: number
          min_pool_balance?: number
          name: string
          network?: string
          router_address?: string | null
          slippage_bps?: number
          token_mint: string
          updated_at?: string
          wmon_address?: string | null
        }
        Update: {
          chain?: string
          created_at?: string
          dex?: string
          enabled?: boolean
          id?: string
          last_run_at?: string | null
          max_notional_per_run?: number
          min_interval_minutes?: number
          min_pool_balance?: number
          name?: string
          network?: string
          router_address?: string | null
          slippage_bps?: number
          token_mint?: string
          updated_at?: string
          wmon_address?: string | null
        }
        Relationships: []
      }
      card_stack_items: {
        Row: {
          created_at: string
          created_by: string | null
          cta_label: string | null
          description: string | null
          display_order: number
          href: string | null
          id: string
          image_url: string | null
          is_active: boolean
          tag: string | null
          title: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          description?: string | null
          display_order?: number
          href?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          tag?: string | null
          title: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string | null
          cta_label?: string | null
          description?: string | null
          display_order?: number
          href?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          tag?: string | null
          title?: string
          updated_at?: string
        }
        Relationships: []
      }
      challenge_badges: {
        Row: {
          badge_icon: string
          badge_name: string
          badge_type: string
          challenge_id: string | null
          description: string | null
          earned_at: string
          id: string
          metadata: Json | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          badge_icon: string
          badge_name: string
          badge_type: string
          challenge_id?: string | null
          description?: string | null
          earned_at?: string
          id?: string
          metadata?: Json | null
          user_id: string
        }
        Update: {
          badge_icon?: string
          badge_name?: string
          badge_type?: string
          challenge_id?: string | null
          description?: string | null
          earned_at?: string
          id?: string
          metadata?: Json | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "challenge_badges_challenge_id_fkey"
            columns: ["challenge_id"]
            isOneToOne: false
            referencedRelation: "streak_challenges"
            referencedColumns: ["id"]
          },
        ]
      }
      channel_emotes: {
        Row: {
          created_at: string
          id: string
          image_url: string
          is_active: boolean
          name: string
          streamer_id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          image_url: string
          is_active?: boolean
          name: string
          streamer_id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          id?: string
          image_url?: string
          is_active?: boolean
          name?: string
          streamer_id?: string
          updated_at?: string
        }
        Relationships: []
      }
      chat_message_reactions: {
        Row: {
          created_at: string
          emoji: string
          id: string
          message_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          emoji: string
          id?: string
          message_id: string
          user_id: string
        }
        Update: {
          created_at?: string
          emoji?: string
          id?: string
          message_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "chat_message_reactions_message_id_fkey"
            columns: ["message_id"]
            isOneToOne: false
            referencedRelation: "stream_chat_messages"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_comments: {
        Row: {
          clip_id: string
          content: string
          created_at: string
          id: string
          parent_id: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clip_id: string
          content: string
          created_at?: string
          id?: string
          parent_id?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          clip_id?: string
          content?: string
          created_at?: string
          id?: string
          parent_id?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clip_comments_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "clips"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "clip_comments_parent_id_fkey"
            columns: ["parent_id"]
            isOneToOne: false
            referencedRelation: "clip_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_events: {
        Row: {
          clip_id: string
          created_at: string
          event_type: string
          id: string
          platform: string | null
          viewer_id: string | null
        }
        ComputedFields: never
        Insert: {
          clip_id: string
          created_at?: string
          event_type: string
          id?: string
          platform?: string | null
          viewer_id?: string | null
        }
        Update: {
          clip_id?: string
          created_at?: string
          event_type?: string
          id?: string
          platform?: string | null
          viewer_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "clip_events_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "clips"
            referencedColumns: ["id"]
          },
        ]
      }
      clip_reactions: {
        Row: {
          clip_id: string
          created_at: string
          emoji: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          clip_id: string
          created_at?: string
          emoji: string
          id?: string
          user_id: string
        }
        Update: {
          clip_id?: string
          created_at?: string
          emoji?: string
          id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "clip_reactions_clip_id_fkey"
            columns: ["clip_id"]
            isOneToOne: false
            referencedRelation: "clips"
            referencedColumns: ["id"]
          },
        ]
      }
      clips: {
        Row: {
          clip_url: string | null
          created_at: string
          description: string | null
          duration_seconds: number
          id: string
          start_time_seconds: number
          stream_id: string | null
          thumbnail_url: string | null
          title: string
          user_id: string
          views: number
        }
        ComputedFields: never
        Insert: {
          clip_url?: string | null
          created_at?: string
          description?: string | null
          duration_seconds?: number
          id?: string
          start_time_seconds?: number
          stream_id?: string | null
          thumbnail_url?: string | null
          title: string
          user_id: string
          views?: number
        }
        Update: {
          clip_url?: string | null
          created_at?: string
          description?: string | null
          duration_seconds?: number
          id?: string
          start_time_seconds?: number
          stream_id?: string | null
          thumbnail_url?: string | null
          title?: string
          user_id?: string
          views?: number
        }
        Relationships: [
          {
            foreignKeyName: "clips_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "streams"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_audio_metadata: {
        Row: {
          album: string | null
          artist: string | null
          artwork_id: string
          audio_url: string
          bpm: number | null
          collection_id: string
          cover_art_url: string
          created_at: string | null
          duration_seconds: number | null
          genre: string | null
          id: string
          track_number: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          album?: string | null
          artist?: string | null
          artwork_id: string
          audio_url: string
          bpm?: number | null
          collection_id: string
          cover_art_url: string
          created_at?: string | null
          duration_seconds?: number | null
          genre?: string | null
          id?: string
          track_number?: number | null
          updated_at?: string | null
        }
        Update: {
          album?: string | null
          artist?: string | null
          artwork_id?: string
          audio_url?: string
          bpm?: number | null
          collection_id?: string
          cover_art_url?: string
          created_at?: string | null
          duration_seconds?: number | null
          genre?: string | null
          id?: string
          track_number?: number | null
          updated_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "collection_audio_metadata_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      collection_buyback_contributions: {
        Row: {
          chain: string
          collection_id: string
          contribution_pct: number
          contribution_sol: number
          created_at: string
          error: string | null
          event_id: string | null
          id: string
          listing_id: string | null
          mint_revenue_sol: number
          program_id: string | null
          source: string
          status: string
          tx_signature: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          chain?: string
          collection_id: string
          contribution_pct: number
          contribution_sol: number
          created_at?: string
          error?: string | null
          event_id?: string | null
          id?: string
          listing_id?: string | null
          mint_revenue_sol: number
          program_id?: string | null
          source?: string
          status?: string
          tx_signature?: string | null
          updated_at?: string
        }
        Update: {
          chain?: string
          collection_id?: string
          contribution_pct?: number
          contribution_sol?: number
          created_at?: string
          error?: string | null
          event_id?: string | null
          id?: string
          listing_id?: string | null
          mint_revenue_sol?: number
          program_id?: string | null
          source?: string
          status?: string
          tx_signature?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "collection_buyback_contributions_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_buyback_contributions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "buyback_events"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_buyback_contributions_event_id_fkey"
            columns: ["event_id"]
            isOneToOne: false
            referencedRelation: "buyback_events_public"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_buyback_contributions_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "onchain_nft_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "collection_buyback_contributions_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "buyback_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      collections: {
        Row: {
          artworks_metadata: Json | null
          banner_url: string | null
          buyback_contribution_pct: number | null
          buyback_enabled: boolean
          candy_guard_address: string | null
          candy_machine_address: string | null
          chain: string
          closed_at: string | null
          closed_tx_signature: string | null
          collection_mint_address: string | null
          collection_type: string
          contract_address: string | null
          created_at: string
          creator_address: string
          creator_id: string
          deleted_at: string | null
          description: string | null
          id: string
          image_url: string | null
          ipfs_base_cid: string | null
          is_revealed: boolean
          items_loaded: number
          last_deploy_error: string | null
          layers_metadata: Json | null
          manifest_root: string | null
          media_type: string | null
          mint_end_date: string | null
          mint_intro_video_url: string | null
          mint_processing_gif_url: string | null
          minted: number
          name: string
          phases: NonNullable<Json>
          royalty_percent: number
          scheduled_permanent_delete_at: string | null
          scheduled_reveal_at: string | null
          social_discord: string | null
          social_telegram: string | null
          social_twitter: string | null
          social_website: string | null
          status: string
          symbol: string
          total_supply: number
          trait_rules: Json | null
          unrevealed_image_url: string | null
          updated_at: string
          vanity_skipped: boolean
          vanity_suffix: string | null
        }
        ComputedFields: never
        Insert: {
          artworks_metadata?: Json | null
          banner_url?: string | null
          buyback_contribution_pct?: number | null
          buyback_enabled?: boolean
          candy_guard_address?: string | null
          candy_machine_address?: string | null
          chain?: string
          closed_at?: string | null
          closed_tx_signature?: string | null
          collection_mint_address?: string | null
          collection_type?: string
          contract_address?: string | null
          created_at?: string
          creator_address: string
          creator_id: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          ipfs_base_cid?: string | null
          is_revealed?: boolean
          items_loaded?: number
          last_deploy_error?: string | null
          layers_metadata?: Json | null
          manifest_root?: string | null
          media_type?: string | null
          mint_end_date?: string | null
          mint_intro_video_url?: string | null
          mint_processing_gif_url?: string | null
          minted?: number
          name: string
          phases?: NonNullable<Json>
          royalty_percent?: number
          scheduled_permanent_delete_at?: string | null
          scheduled_reveal_at?: string | null
          social_discord?: string | null
          social_telegram?: string | null
          social_twitter?: string | null
          social_website?: string | null
          status?: string
          symbol: string
          total_supply?: number
          trait_rules?: Json | null
          unrevealed_image_url?: string | null
          updated_at?: string
          vanity_skipped?: boolean
          vanity_suffix?: string | null
        }
        Update: {
          artworks_metadata?: Json | null
          banner_url?: string | null
          buyback_contribution_pct?: number | null
          buyback_enabled?: boolean
          candy_guard_address?: string | null
          candy_machine_address?: string | null
          chain?: string
          closed_at?: string | null
          closed_tx_signature?: string | null
          collection_mint_address?: string | null
          collection_type?: string
          contract_address?: string | null
          created_at?: string
          creator_address?: string
          creator_id?: string
          deleted_at?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          ipfs_base_cid?: string | null
          is_revealed?: boolean
          items_loaded?: number
          last_deploy_error?: string | null
          layers_metadata?: Json | null
          manifest_root?: string | null
          media_type?: string | null
          mint_end_date?: string | null
          mint_intro_video_url?: string | null
          mint_processing_gif_url?: string | null
          minted?: number
          name?: string
          phases?: NonNullable<Json>
          royalty_percent?: number
          scheduled_permanent_delete_at?: string | null
          scheduled_reveal_at?: string | null
          social_discord?: string | null
          social_telegram?: string | null
          social_twitter?: string | null
          social_website?: string | null
          status?: string
          symbol?: string
          total_supply?: number
          trait_rules?: Json | null
          unrevealed_image_url?: string | null
          updated_at?: string
          vanity_skipped?: boolean
          vanity_suffix?: string | null
        }
        Relationships: []
      }
      comment_reports: {
        Row: {
          comment_id: string
          created_at: string
          details: string | null
          id: string
          reason: string
          reporter_id: string
          status: string
        }
        ComputedFields: never
        Insert: {
          comment_id: string
          created_at?: string
          details?: string | null
          id?: string
          reason: string
          reporter_id: string
          status?: string
        }
        Update: {
          comment_id?: string
          created_at?: string
          details?: string | null
          id?: string
          reason?: string
          reporter_id?: string
          status?: string
        }
        Relationships: [
          {
            foreignKeyName: "comment_reports_comment_id_fkey"
            columns: ["comment_id"]
            isOneToOne: false
            referencedRelation: "clip_comments"
            referencedColumns: ["id"]
          },
        ]
      }
      creator_beta_applications: {
        Row: {
          admin_notes: string | null
          content_type: string
          created_at: string | null
          display_name: string
          email: string
          id: string
          interview_notes: string | null
          interview_room_id: string | null
          interview_scheduled_at: string | null
          motivation: string | null
          portfolio_urls: string[]
          reviewed_at: string | null
          reviewed_by: string | null
          social_links: Json | null
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          content_type: string
          created_at?: string | null
          display_name: string
          email: string
          id?: string
          interview_notes?: string | null
          interview_room_id?: string | null
          interview_scheduled_at?: string | null
          motivation?: string | null
          portfolio_urls?: string[]
          reviewed_at?: string | null
          reviewed_by?: string | null
          social_links?: Json | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          content_type?: string
          created_at?: string | null
          display_name?: string
          email?: string
          id?: string
          interview_notes?: string | null
          interview_room_id?: string | null
          interview_scheduled_at?: string | null
          motivation?: string | null
          portfolio_urls?: string[]
          reviewed_at?: string | null
          reviewed_by?: string | null
          social_links?: Json | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      deploy_payments: {
        Row: {
          collection_id: string | null
          created_at: string
          deploy_result: Json | null
          lamports: number
          network: string
          payment_signature: string
          status: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collection_id?: string | null
          created_at?: string
          deploy_result?: Json | null
          lamports: number
          network: string
          payment_signature: string
          status?: string
          user_id: string
        }
        Update: {
          collection_id?: string | null
          created_at?: string
          deploy_result?: Json | null
          lamports?: number
          network?: string
          payment_signature?: string
          status?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "deploy_payments_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      deploy_refunds: {
        Row: {
          collection_id: string | null
          created_at: string
          creator_address: string
          lamports: number
          network: string
          payment_signature: string
          reason: string | null
          refund_signature: string
        }
        ComputedFields: never
        Insert: {
          collection_id?: string | null
          created_at?: string
          creator_address: string
          lamports: number
          network: string
          payment_signature: string
          reason?: string | null
          refund_signature: string
        }
        Update: {
          collection_id?: string | null
          created_at?: string
          creator_address?: string
          lamports?: number
          network?: string
          payment_signature?: string
          reason?: string | null
          refund_signature?: string
        }
        Relationships: [
          {
            foreignKeyName: "deploy_refunds_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      earnings: {
        Row: {
          amount: number
          claimed_at: string | null
          created_at: string
          currency: string
          from_address: string | null
          from_user_id: string | null
          from_username: string | null
          id: string
          is_claimed: boolean
          message: string | null
          stream_id: string | null
          tx_signature: string | null
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          claimed_at?: string | null
          created_at?: string
          currency?: string
          from_address?: string | null
          from_user_id?: string | null
          from_username?: string | null
          id?: string
          is_claimed?: boolean
          message?: string | null
          stream_id?: string | null
          tx_signature?: string | null
          type: string
          user_id: string
        }
        Update: {
          amount?: number
          claimed_at?: string | null
          created_at?: string
          currency?: string
          from_address?: string | null
          from_user_id?: string | null
          from_username?: string | null
          id?: string
          is_claimed?: boolean
          message?: string | null
          stream_id?: string | null
          tx_signature?: string | null
          type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "earnings_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "streams"
            referencedColumns: ["id"]
          },
        ]
      }
      error_logs: {
        Row: {
          category: string | null
          component_name: string | null
          component_stack: string | null
          created_at: string
          error_message: string
          error_stack: string | null
          id: string
          is_resolved: boolean | null
          metadata: Json | null
          resolution_notes: string | null
          resolved_at: string | null
          resolved_by: string | null
          severity: string | null
          url: string | null
          user_agent: string | null
          user_id: string | null
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          component_name?: string | null
          component_stack?: string | null
          created_at?: string
          error_message: string
          error_stack?: string | null
          id?: string
          is_resolved?: boolean | null
          metadata?: Json | null
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
          wallet_address?: string | null
        }
        Update: {
          category?: string | null
          component_name?: string | null
          component_stack?: string | null
          created_at?: string
          error_message?: string
          error_stack?: string | null
          id?: string
          is_resolved?: boolean | null
          metadata?: Json | null
          resolution_notes?: string | null
          resolved_at?: string | null
          resolved_by?: string | null
          severity?: string | null
          url?: string | null
          user_agent?: string | null
          user_id?: string | null
          wallet_address?: string | null
        }
        Relationships: []
      }
      feature_locks: {
        Row: {
          created_at: string | null
          description: string | null
          feature_key: string
          feature_name: string
          id: string
          is_enabled: boolean | null
          required_followers: number | null
          required_subscribers: number | null
          updated_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string | null
          description?: string | null
          feature_key: string
          feature_name: string
          id?: string
          is_enabled?: boolean | null
          required_followers?: number | null
          required_subscribers?: number | null
          updated_at?: string | null
        }
        Update: {
          created_at?: string | null
          description?: string | null
          feature_key?: string
          feature_name?: string
          id?: string
          is_enabled?: boolean | null
          required_followers?: number | null
          required_subscribers?: number | null
          updated_at?: string | null
        }
        Relationships: []
      }
      featured_collections: {
        Row: {
          collection_id: string
          created_at: string
          created_by: string | null
          display_order: number
          end_date: string
          feature_type: string
          id: string
          is_active: boolean
          start_date: string
        }
        ComputedFields: never
        Insert: {
          collection_id: string
          created_at?: string
          created_by?: string | null
          display_order?: number
          end_date: string
          feature_type: string
          id?: string
          is_active?: boolean
          start_date: string
        }
        Update: {
          collection_id?: string
          created_at?: string
          created_by?: string | null
          display_order?: number
          end_date?: string
          feature_type?: string
          id?: string
          is_active?: boolean
          start_date?: string
        }
        Relationships: [
          {
            foreignKeyName: "featured_collections_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      followers: {
        Row: {
          created_at: string
          follower_id: string
          id: string
          streamer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          follower_id: string
          id?: string
          streamer_id: string
        }
        Update: {
          created_at?: string
          follower_id?: string
          id?: string
          streamer_id?: string
        }
        Relationships: []
      }
      governance_config: {
        Row: {
          chain_id: number
          created_at: string
          governance_collection_id: string | null
          governance_type: string | null
          governor_address: string
          id: string
          is_active: boolean
          nft_voting_tiers: Json | null
          proposal_threshold: number
          quorum_percentage: number
          timelock_address: string
          timelock_delay_seconds: number
          token_address: string | null
          updated_at: string
          voting_delay_blocks: number
          voting_period_blocks: number
        }
        ComputedFields: never
        Insert: {
          chain_id: number
          created_at?: string
          governance_collection_id?: string | null
          governance_type?: string | null
          governor_address: string
          id?: string
          is_active?: boolean
          nft_voting_tiers?: Json | null
          proposal_threshold?: number
          quorum_percentage?: number
          timelock_address: string
          timelock_delay_seconds?: number
          token_address?: string | null
          updated_at?: string
          voting_delay_blocks?: number
          voting_period_blocks?: number
        }
        Update: {
          chain_id?: number
          created_at?: string
          governance_collection_id?: string | null
          governance_type?: string | null
          governor_address?: string
          id?: string
          is_active?: boolean
          nft_voting_tiers?: Json | null
          proposal_threshold?: number
          quorum_percentage?: number
          timelock_address?: string
          timelock_delay_seconds?: number
          token_address?: string | null
          updated_at?: string
          voting_delay_blocks?: number
          voting_period_blocks?: number
        }
        Relationships: [
          {
            foreignKeyName: "governance_config_governance_collection_id_fkey"
            columns: ["governance_collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      governance_delegations: {
        Row: {
          created_at: string
          delegate_address: string
          delegator_address: string
          id: string
          tx_hash: string | null
          updated_at: string
          voting_power: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          delegate_address: string
          delegator_address: string
          id?: string
          tx_hash?: string | null
          updated_at?: string
          voting_power?: number
        }
        Update: {
          created_at?: string
          delegate_address?: string
          delegator_address?: string
          id?: string
          tx_hash?: string | null
          updated_at?: string
          voting_power?: number
        }
        Relationships: []
      }
      governance_proposals: {
        Row: {
          abstain_votes: number
          against_votes: number
          calldatas: NonNullable<Json>
          canceled_at: string | null
          created_at: string
          description: string
          end_block: number
          executed_at: string | null
          execution_tx_hash: string | null
          for_votes: number
          id: string
          proposal_id: string
          proposer_address: string
          queued_at: string | null
          quorum_votes: number
          start_block: number
          status: string
          targets: NonNullable<Json>
          title: string
          tx_hash: string | null
          values: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          abstain_votes?: number
          against_votes?: number
          calldatas?: NonNullable<Json>
          canceled_at?: string | null
          created_at?: string
          description: string
          end_block: number
          executed_at?: string | null
          execution_tx_hash?: string | null
          for_votes?: number
          id?: string
          proposal_id: string
          proposer_address: string
          queued_at?: string | null
          quorum_votes?: number
          start_block: number
          status?: string
          targets?: NonNullable<Json>
          title: string
          tx_hash?: string | null
          values?: NonNullable<Json>
        }
        Update: {
          abstain_votes?: number
          against_votes?: number
          calldatas?: NonNullable<Json>
          canceled_at?: string | null
          created_at?: string
          description?: string
          end_block?: number
          executed_at?: string | null
          execution_tx_hash?: string | null
          for_votes?: number
          id?: string
          proposal_id?: string
          proposer_address?: string
          queued_at?: string | null
          quorum_votes?: number
          start_block?: number
          status?: string
          targets?: NonNullable<Json>
          title?: string
          tx_hash?: string | null
          values?: NonNullable<Json>
        }
        Relationships: []
      }
      governance_token_holders: {
        Row: {
          balance: number
          delegated_to: string | null
          delegators_count: number
          id: string
          is_delegate: boolean
          nft_count: number | null
          nft_ids: string[] | null
          rarity_breakdown: Json | null
          updated_at: string
          user_id: string | null
          voting_power: number
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          balance?: number
          delegated_to?: string | null
          delegators_count?: number
          id?: string
          is_delegate?: boolean
          nft_count?: number | null
          nft_ids?: string[] | null
          rarity_breakdown?: Json | null
          updated_at?: string
          user_id?: string | null
          voting_power?: number
          wallet_address: string
        }
        Update: {
          balance?: number
          delegated_to?: string | null
          delegators_count?: number
          id?: string
          is_delegate?: boolean
          nft_count?: number | null
          nft_ids?: string[] | null
          rarity_breakdown?: Json | null
          updated_at?: string
          user_id?: string | null
          voting_power?: number
          wallet_address?: string
        }
        Relationships: []
      }
      governance_votes: {
        Row: {
          created_at: string
          id: string
          proposal_id: string
          reason: string | null
          support: number
          tx_hash: string | null
          voter_address: string
          voter_id: string | null
          weight: number
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          proposal_id: string
          reason?: string | null
          support: number
          tx_hash?: string | null
          voter_address: string
          voter_id?: string | null
          weight?: number
        }
        Update: {
          created_at?: string
          id?: string
          proposal_id?: string
          reason?: string | null
          support?: number
          tx_hash?: string | null
          voter_address?: string
          voter_id?: string | null
          weight?: number
        }
        Relationships: [
          {
            foreignKeyName: "governance_votes_proposal_id_fkey"
            columns: ["proposal_id"]
            isOneToOne: false
            referencedRelation: "governance_proposals"
            referencedColumns: ["id"]
          },
        ]
      }
      lily_blind_box_purchases: {
        Row: {
          blind_box_id: string
          created_at: string
          id: string
          quantity: number
          rewards_received: NonNullable<Json>
          total_paid: number
          tx_hash: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          blind_box_id: string
          created_at?: string
          id?: string
          quantity?: number
          rewards_received?: NonNullable<Json>
          total_paid?: number
          tx_hash?: string | null
          user_id: string
        }
        Update: {
          blind_box_id?: string
          created_at?: string
          id?: string
          quantity?: number
          rewards_received?: NonNullable<Json>
          total_paid?: number
          tx_hash?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "lily_blind_box_purchases_blind_box_id_fkey"
            columns: ["blind_box_id"]
            isOneToOne: false
            referencedRelation: "lily_blind_boxes"
            referencedColumns: ["id"]
          },
        ]
      }
      lily_blind_boxes: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          end_date: string
          id: string
          image_url: string | null
          is_active: boolean
          max_per_user: number | null
          name: string
          price: number
          remaining_supply: number
          rewards: NonNullable<Json>
          start_date: string
          total_supply: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          end_date: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_per_user?: number | null
          name: string
          price?: number
          remaining_supply?: number
          rewards?: NonNullable<Json>
          start_date: string
          total_supply?: number
          updated_at?: string
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          end_date?: string
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_per_user?: number | null
          name?: string
          price?: number
          remaining_supply?: number
          rewards?: NonNullable<Json>
          start_date?: string
          total_supply?: number
          updated_at?: string
        }
        Relationships: []
      }
      lily_raffle_entries: {
        Row: {
          created_at: string
          id: string
          raffle_id: string
          ticket_count: number
          total_paid: number
          tx_hash: string | null
          user_id: string
          verified_at: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          raffle_id: string
          ticket_count?: number
          total_paid?: number
          tx_hash?: string | null
          user_id: string
          verified_at?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          raffle_id?: string
          ticket_count?: number
          total_paid?: number
          tx_hash?: string | null
          user_id?: string
          verified_at?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "lily_raffle_entries_raffle_id_fkey"
            columns: ["raffle_id"]
            isOneToOne: false
            referencedRelation: "lily_raffles"
            referencedColumns: ["id"]
          },
        ]
      }
      lily_raffles: {
        Row: {
          created_at: string
          created_by: string
          description: string | null
          drawn_at: string | null
          end_date: string
          entry_price: number
          id: string
          image_url: string | null
          is_active: boolean
          is_drawn: boolean
          max_tickets_per_user: number | null
          name: string
          prize_details: NonNullable<Json>
          prize_type: string
          required_collection_id: string | null
          start_date: string
          total_tickets: number | null
          updated_at: string
          winner_count: number
          winners: Json | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by: string
          description?: string | null
          drawn_at?: string | null
          end_date: string
          entry_price?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_drawn?: boolean
          max_tickets_per_user?: number | null
          name: string
          prize_details?: NonNullable<Json>
          prize_type?: string
          required_collection_id?: string | null
          start_date: string
          total_tickets?: number | null
          updated_at?: string
          winner_count?: number
          winners?: Json | null
        }
        Update: {
          created_at?: string
          created_by?: string
          description?: string | null
          drawn_at?: string | null
          end_date?: string
          entry_price?: number
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_drawn?: boolean
          max_tickets_per_user?: number | null
          name?: string
          prize_details?: NonNullable<Json>
          prize_type?: string
          required_collection_id?: string | null
          start_date?: string
          total_tickets?: number | null
          updated_at?: string
          winner_count?: number
          winners?: Json | null
        }
        Relationships: [
          {
            foreignKeyName: "lily_raffles_required_collection_id_fkey"
            columns: ["required_collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      linked_wallets: {
        Row: {
          chain: string
          id: string
          is_primary: boolean
          label: string | null
          linked_at: string
          profile_id: string
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          chain?: string
          id?: string
          is_primary?: boolean
          label?: string | null
          linked_at?: string
          profile_id: string
          wallet_address: string
        }
        Update: {
          chain?: string
          id?: string
          is_primary?: boolean
          label?: string | null
          linked_at?: string
          profile_id?: string
          wallet_address?: string
        }
        Relationships: [
          {
            foreignKeyName: "linked_wallets_profile_id_fkey"
            columns: ["profile_id"]
            isOneToOne: false
            referencedRelation: "user_profiles"
            referencedColumns: ["id"]
          },
        ]
      }
      market_pulse_cache: {
        Row: {
          chain: string
          fetched_at: string
          payload: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          chain: string
          fetched_at?: string
          payload: NonNullable<Json>
        }
        Update: {
          chain?: string
          fetched_at?: string
          payload?: NonNullable<Json>
        }
        Relationships: []
      }
      marketplace_applications: {
        Row: {
          collection_address: string
          created_at: string
          description: string | null
          id: string
          image_url: string | null
          name: string
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: string
          symbol: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collection_address: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          symbol: string
          updated_at?: string
          user_id: string
        }
        Update: {
          collection_address?: string
          created_at?: string
          description?: string | null
          id?: string
          image_url?: string | null
          name?: string
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: string
          symbol?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      meta_transactions: {
        Row: {
          action_type: string
          collection_id: string | null
          created_at: string
          deadline: string
          error_message: string | null
          gas_paid_by: string | null
          gas_used: number | null
          id: string
          nonce: number
          processed_at: string | null
          signature: string
          status: string
          tx_hash: string | null
          typed_data: NonNullable<Json>
          user_address: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          action_type: string
          collection_id?: string | null
          created_at?: string
          deadline: string
          error_message?: string | null
          gas_paid_by?: string | null
          gas_used?: number | null
          id?: string
          nonce: number
          processed_at?: string | null
          signature: string
          status?: string
          tx_hash?: string | null
          typed_data: NonNullable<Json>
          user_address: string
          user_id: string
        }
        Update: {
          action_type?: string
          collection_id?: string | null
          created_at?: string
          deadline?: string
          error_message?: string | null
          gas_paid_by?: string | null
          gas_used?: number | null
          id?: string
          nonce?: number
          processed_at?: string | null
          signature?: string
          status?: string
          tx_hash?: string | null
          typed_data?: NonNullable<Json>
          user_address?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "meta_transactions_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      mint_sessions: {
        Row: {
          asset_ids: Json | null
          collection_address: string | null
          created_at: string
          creator_address: string
          error_message: string | null
          id: string
          items_minted: number | null
          items_requested: number | null
          status: string
          tree_address: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_ids?: Json | null
          collection_address?: string | null
          created_at?: string
          creator_address: string
          error_message?: string | null
          id: string
          items_minted?: number | null
          items_requested?: number | null
          status?: string
          tree_address?: string | null
          updated_at?: string
        }
        Update: {
          asset_ids?: Json | null
          collection_address?: string | null
          created_at?: string
          creator_address?: string
          error_message?: string | null
          id?: string
          items_minted?: number | null
          items_requested?: number | null
          status?: string
          tree_address?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      mint_transactions: {
        Row: {
          batch_end: number | null
          batch_start: number | null
          created_at: string
          id: string
          session_id: string | null
          status: string | null
          tx_signature: string | null
          tx_type: string | null
        }
        ComputedFields: never
        Insert: {
          batch_end?: number | null
          batch_start?: number | null
          created_at?: string
          id?: string
          session_id?: string | null
          status?: string | null
          tx_signature?: string | null
          tx_type?: string | null
        }
        Update: {
          batch_end?: number | null
          batch_start?: number | null
          created_at?: string
          id?: string
          session_id?: string | null
          status?: string | null
          tx_signature?: string | null
          tx_type?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "mint_transactions_session_id_fkey"
            columns: ["session_id"]
            isOneToOne: false
            referencedRelation: "mint_sessions"
            referencedColumns: ["id"]
          },
        ]
      }
      minted_nfts: {
        Row: {
          asset_id: string | null
          attributes: Json | null
          chain: string | null
          collection_id: string | null
          creator_address: string | null
          description: string | null
          id: string
          image_url: string | null
          is_revealed: boolean
          metadata_uri: string | null
          mint_transaction: string | null
          minted_at: string
          name: string | null
          owner_address: string
          owner_id: string | null
          revealed_at: string | null
          status: string | null
          token_id: number
          tx_hash: string | null
        }
        ComputedFields: never
        Insert: {
          asset_id?: string | null
          attributes?: Json | null
          chain?: string | null
          collection_id?: string | null
          creator_address?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_revealed?: boolean
          metadata_uri?: string | null
          mint_transaction?: string | null
          minted_at?: string
          name?: string | null
          owner_address: string
          owner_id?: string | null
          revealed_at?: string | null
          status?: string | null
          token_id: number
          tx_hash?: string | null
        }
        Update: {
          asset_id?: string | null
          attributes?: Json | null
          chain?: string | null
          collection_id?: string | null
          creator_address?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_revealed?: boolean
          metadata_uri?: string | null
          mint_transaction?: string | null
          minted_at?: string
          name?: string | null
          owner_address?: string
          owner_id?: string | null
          revealed_at?: string | null
          status?: string | null
          token_id?: number
          tx_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "minted_nfts_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_actions: {
        Row: {
          action_by: string | null
          action_type: string
          created_at: string
          id: string
          new_status: Database["public"]["Enums"]["moderation_status"] | null
          notes: string | null
          previous_status:
            | Database["public"]["Enums"]["moderation_status"]
            | null
          queue_id: string | null
        }
        ComputedFields: never
        Insert: {
          action_by?: string | null
          action_type: string
          created_at?: string
          id?: string
          new_status?: Database["public"]["Enums"]["moderation_status"] | null
          notes?: string | null
          previous_status?:
            | Database["public"]["Enums"]["moderation_status"]
            | null
          queue_id?: string | null
        }
        Update: {
          action_by?: string | null
          action_type?: string
          created_at?: string
          id?: string
          new_status?: Database["public"]["Enums"]["moderation_status"] | null
          notes?: string | null
          previous_status?:
            | Database["public"]["Enums"]["moderation_status"]
            | null
          queue_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "moderation_actions_queue_id_fkey"
            columns: ["queue_id"]
            isOneToOne: false
            referencedRelation: "moderation_queue"
            referencedColumns: ["id"]
          },
        ]
      }
      moderation_queue: {
        Row: {
          ai_details: Json | null
          ai_reasons: Database["public"]["Enums"]["moderation_reason"][] | null
          ai_score: number | null
          content_text: string | null
          content_type: Database["public"]["Enums"]["moderation_content_type"]
          content_url: string | null
          created_at: string
          id: string
          reference_id: string | null
          reference_table: string | null
          review_notes: string | null
          reviewed_at: string | null
          reviewed_by: string | null
          status: Database["public"]["Enums"]["moderation_status"]
          submitted_by: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          ai_details?: Json | null
          ai_reasons?: Database["public"]["Enums"]["moderation_reason"][] | null
          ai_score?: number | null
          content_text?: string | null
          content_type: Database["public"]["Enums"]["moderation_content_type"]
          content_url?: string | null
          created_at?: string
          id?: string
          reference_id?: string | null
          reference_table?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["moderation_status"]
          submitted_by?: string | null
          updated_at?: string
        }
        Update: {
          ai_details?: Json | null
          ai_reasons?: Database["public"]["Enums"]["moderation_reason"][] | null
          ai_score?: number | null
          content_text?: string | null
          content_type?: Database["public"]["Enums"]["moderation_content_type"]
          content_url?: string | null
          created_at?: string
          id?: string
          reference_id?: string | null
          reference_table?: string | null
          review_notes?: string | null
          reviewed_at?: string | null
          reviewed_by?: string | null
          status?: Database["public"]["Enums"]["moderation_status"]
          submitted_by?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      nft_listings: {
        Row: {
          buyer_address: string | null
          buyer_id: string | null
          created_at: string
          currency: string
          delegate_tx: string | null
          delivery_error: string | null
          delivery_tx: string | null
          expires_at: string | null
          id: string
          network: string
          nft_id: string
          payment_tx: string | null
          platform_fee_amount: number | null
          price: number
          royalty_amount: number | null
          seller_address: string
          seller_claimed: boolean
          seller_claimed_at: string | null
          seller_id: string
          seller_proceeds: number | null
          sold_at: string | null
          status: string
          tx_hash: string | null
        }
        ComputedFields: never
        Insert: {
          buyer_address?: string | null
          buyer_id?: string | null
          created_at?: string
          currency?: string
          delegate_tx?: string | null
          delivery_error?: string | null
          delivery_tx?: string | null
          expires_at?: string | null
          id?: string
          network?: string
          nft_id: string
          payment_tx?: string | null
          platform_fee_amount?: number | null
          price: number
          royalty_amount?: number | null
          seller_address: string
          seller_claimed?: boolean
          seller_claimed_at?: string | null
          seller_id: string
          seller_proceeds?: number | null
          sold_at?: string | null
          status?: string
          tx_hash?: string | null
        }
        Update: {
          buyer_address?: string | null
          buyer_id?: string | null
          created_at?: string
          currency?: string
          delegate_tx?: string | null
          delivery_error?: string | null
          delivery_tx?: string | null
          expires_at?: string | null
          id?: string
          network?: string
          nft_id?: string
          payment_tx?: string | null
          platform_fee_amount?: number | null
          price?: number
          royalty_amount?: number | null
          seller_address?: string
          seller_claimed?: boolean
          seller_claimed_at?: string | null
          seller_id?: string
          seller_proceeds?: number | null
          sold_at?: string | null
          status?: string
          tx_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "nft_listings_nft_id_fkey"
            columns: ["nft_id"]
            isOneToOne: false
            referencedRelation: "minted_nfts"
            referencedColumns: ["id"]
          },
        ]
      }
      nft_mints: {
        Row: {
          collection_id: string | null
          created_at: string
          creator_amount_sol: number
          id: string
          mint_address: string
          minter_address: string
          phase_id: string | null
          platform_fee_sol: number
          price_sol: number
          transaction_signature: string
        }
        ComputedFields: never
        Insert: {
          collection_id?: string | null
          created_at?: string
          creator_amount_sol?: number
          id?: string
          mint_address: string
          minter_address: string
          phase_id?: string | null
          platform_fee_sol?: number
          price_sol?: number
          transaction_signature: string
        }
        Update: {
          collection_id?: string | null
          created_at?: string
          creator_amount_sol?: number
          id?: string
          mint_address?: string
          minter_address?: string
          phase_id?: string | null
          platform_fee_sol?: number
          price_sol?: number
          transaction_signature?: string
        }
        Relationships: [
          {
            foreignKeyName: "nft_mints_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      nft_offers: {
        Row: {
          created_at: string
          currency: string
          expires_at: string | null
          id: string
          listing_id: string | null
          message: string | null
          nft_id: string
          offer_price: number
          offerer_address: string
          offerer_id: string
          owner_address: string
          owner_id: string
          status: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          listing_id?: string | null
          message?: string | null
          nft_id: string
          offer_price: number
          offerer_address: string
          offerer_id: string
          owner_address: string
          owner_id: string
          status?: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          listing_id?: string | null
          message?: string | null
          nft_id?: string
          offer_price?: number
          offerer_address?: string
          offerer_id?: string
          owner_address?: string
          owner_id?: string
          status?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "nft_offers_listing_id_fkey"
            columns: ["listing_id"]
            isOneToOne: false
            referencedRelation: "nft_listings"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "nft_offers_nft_id_fkey"
            columns: ["nft_id"]
            isOneToOne: false
            referencedRelation: "minted_nfts"
            referencedColumns: ["id"]
          },
        ]
      }
      nft_transactions: {
        Row: {
          collection_id: string | null
          confirmed_at: string | null
          created_at: string
          id: string
          price_paid: number
          quantity: number
          status: string
          token_ids: number[] | null
          tx_hash: string
          tx_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          collection_id?: string | null
          confirmed_at?: string | null
          created_at?: string
          id?: string
          price_paid?: number
          quantity?: number
          status?: string
          token_ids?: number[] | null
          tx_hash: string
          tx_type?: string
          user_id: string
        }
        Update: {
          collection_id?: string | null
          confirmed_at?: string | null
          created_at?: string
          id?: string
          price_paid?: number
          quantity?: number
          status?: string
          token_ids?: number[] | null
          tx_hash?: string
          tx_type?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "nft_transactions_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      notifications: {
        Row: {
          created_at: string
          id: string
          is_read: boolean
          link: string | null
          message: string
          metadata: Json | null
          title: string
          type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message: string
          metadata?: Json | null
          title: string
          type: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_read?: boolean
          link?: string | null
          message?: string
          metadata?: Json | null
          title?: string
          type?: string
          user_id?: string
        }
        Relationships: []
      }
      onchain_nft_auction_bids: {
        Row: {
          amount: number
          auction_id: string
          bidder_address: string
          bidder_id: string
          created_at: string
          id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          auction_id: string
          bidder_address: string
          bidder_id: string
          created_at?: string
          id?: string
        }
        Update: {
          amount?: number
          auction_id?: string
          bidder_address?: string
          bidder_id?: string
          created_at?: string
          id?: string
        }
        Relationships: [
          {
            foreignKeyName: "onchain_nft_auction_bids_auction_id_fkey"
            columns: ["auction_id"]
            isOneToOne: false
            referencedRelation: "onchain_nft_auctions"
            referencedColumns: ["id"]
          },
        ]
      }
      onchain_nft_auctions: {
        Row: {
          asset_address: string
          chain: string
          collection_address: string | null
          collection_name: string | null
          created_at: string
          currency: string
          ends_at: string
          highest_bid: number | null
          highest_bidder_address: string | null
          highest_bidder_id: string | null
          id: string
          image_url: string | null
          min_bid_increment: number
          name: string | null
          reserve_price: number
          seller_address: string
          seller_id: string
          settled_at: string | null
          starts_at: string
          status: string
          tx_hash: string | null
          updated_at: string
          winner_address: string | null
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          asset_address: string
          chain?: string
          collection_address?: string | null
          collection_name?: string | null
          created_at?: string
          currency?: string
          ends_at: string
          highest_bid?: number | null
          highest_bidder_address?: string | null
          highest_bidder_id?: string | null
          id?: string
          image_url?: string | null
          min_bid_increment?: number
          name?: string | null
          reserve_price: number
          seller_address: string
          seller_id: string
          settled_at?: string | null
          starts_at?: string
          status?: string
          tx_hash?: string | null
          updated_at?: string
          winner_address?: string | null
          winner_id?: string | null
        }
        Update: {
          asset_address?: string
          chain?: string
          collection_address?: string | null
          collection_name?: string | null
          created_at?: string
          currency?: string
          ends_at?: string
          highest_bid?: number | null
          highest_bidder_address?: string | null
          highest_bidder_id?: string | null
          id?: string
          image_url?: string | null
          min_bid_increment?: number
          name?: string | null
          reserve_price?: number
          seller_address?: string
          seller_id?: string
          settled_at?: string | null
          starts_at?: string
          status?: string
          tx_hash?: string | null
          updated_at?: string
          winner_address?: string | null
          winner_id?: string | null
        }
        Relationships: []
      }
      onchain_nft_listings: {
        Row: {
          asset_address: string
          buyback_pct: number
          buyer_address: string | null
          buyer_id: string | null
          chain: string
          collection_address: string | null
          collection_name: string | null
          created_at: string
          currency: string
          expires_at: string | null
          id: string
          image_url: string | null
          name: string | null
          price: number
          seller_address: string
          seller_id: string
          sold_at: string | null
          status: string
          tx_hash: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_address: string
          buyback_pct?: number
          buyer_address?: string | null
          buyer_id?: string | null
          chain?: string
          collection_address?: string | null
          collection_name?: string | null
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          image_url?: string | null
          name?: string | null
          price: number
          seller_address: string
          seller_id: string
          sold_at?: string | null
          status?: string
          tx_hash?: string | null
          updated_at?: string
        }
        Update: {
          asset_address?: string
          buyback_pct?: number
          buyer_address?: string | null
          buyer_id?: string | null
          chain?: string
          collection_address?: string | null
          collection_name?: string | null
          created_at?: string
          currency?: string
          expires_at?: string | null
          id?: string
          image_url?: string | null
          name?: string | null
          price?: number
          seller_address?: string
          seller_id?: string
          sold_at?: string | null
          status?: string
          tx_hash?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      platform_fees: {
        Row: {
          chain: string
          collection_id: string | null
          contributed_to_buyback: number
          created_at: string
          fee_amount: number
          fee_type: string
          id: string
          shop_item_id: string | null
          source_volume: number
          tx_hash: string
        }
        ComputedFields: never
        Insert: {
          chain?: string
          collection_id?: string | null
          contributed_to_buyback?: number
          created_at?: string
          fee_amount?: number
          fee_type: string
          id?: string
          shop_item_id?: string | null
          source_volume?: number
          tx_hash: string
        }
        Update: {
          chain?: string
          collection_id?: string | null
          contributed_to_buyback?: number
          created_at?: string
          fee_amount?: number
          fee_type?: string
          id?: string
          shop_item_id?: string | null
          source_volume?: number
          tx_hash?: string
        }
        Relationships: [
          {
            foreignKeyName: "platform_fees_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "platform_fees_shop_item_id_fkey"
            columns: ["shop_item_id"]
            isOneToOne: false
            referencedRelation: "shop_items"
            referencedColumns: ["id"]
          },
        ]
      }
      platform_tokens: {
        Row: {
          created_at: string
          decimals: number
          mint_address: string
          name: string
          network: string
          signature: string | null
          symbol: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          decimals?: number
          mint_address: string
          name: string
          network: string
          signature?: string | null
          symbol: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          decimals?: number
          mint_address?: string
          name?: string
          network?: string
          signature?: string | null
          symbol?: string
          updated_at?: string
        }
        Relationships: []
      }
      playlist_tracks: {
        Row: {
          added_at: string | null
          collection_id: string
          id: string
          playlist_id: string
          position: number
          track_id: string | null
        }
        ComputedFields: never
        Insert: {
          added_at?: string | null
          collection_id: string
          id?: string
          playlist_id: string
          position?: number
          track_id?: string | null
        }
        Update: {
          added_at?: string | null
          collection_id?: string
          id?: string
          playlist_id?: string
          position?: number
          track_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "playlist_tracks_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "playlist_tracks_playlist_id_fkey"
            columns: ["playlist_id"]
            isOneToOne: false
            referencedRelation: "user_playlists"
            referencedColumns: ["id"]
          },
        ]
      }
      push_subscriptions: {
        Row: {
          auth: string
          created_at: string
          endpoint: string
          id: string
          p256dh: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          auth: string
          created_at?: string
          endpoint: string
          id?: string
          p256dh: string
          user_id: string
        }
        Update: {
          auth?: string
          created_at?: string
          endpoint?: string
          id?: string
          p256dh?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_codes: {
        Row: {
          code: string
          created_at: string
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          code: string
          created_at?: string
          id?: string
          user_id: string
        }
        Update: {
          code?: string
          created_at?: string
          id?: string
          user_id?: string
        }
        Relationships: []
      }
      referral_signups: {
        Row: {
          created_at: string
          id: string
          referral_code: string
          referred_user_id: string
          referrer_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          referral_code: string
          referred_user_id: string
          referrer_id: string
        }
        Update: {
          created_at?: string
          id?: string
          referral_code?: string
          referred_user_id?: string
          referrer_id?: string
        }
        Relationships: []
      }
      reward_payout_batches: {
        Row: {
          approved_by: string | null
          created_at: string
          created_by: string
          id: string
          network: string
          paid_at: string | null
          payer_wallet: string | null
          period_end: string
          period_start: string
          status: string
          submitted_at: string | null
          total_lamports: number
          tx_signature: string | null
        }
        ComputedFields: never
        Insert: {
          approved_by?: string | null
          created_at?: string
          created_by: string
          id?: string
          network: string
          paid_at?: string | null
          payer_wallet?: string | null
          period_end: string
          period_start: string
          status?: string
          submitted_at?: string | null
          total_lamports: number
          tx_signature?: string | null
        }
        Update: {
          approved_by?: string | null
          created_at?: string
          created_by?: string
          id?: string
          network?: string
          paid_at?: string | null
          payer_wallet?: string | null
          period_end?: string
          period_start?: string
          status?: string
          submitted_at?: string | null
          total_lamports?: number
          tx_signature?: string | null
        }
        Relationships: []
      }
      reward_payout_items: {
        Row: {
          batch_id: string
          id: string
          lamports: number
          rank: number
          user_id: string
          wallet_address: string
          weighted_volume: number
        }
        ComputedFields: never
        Insert: {
          batch_id: string
          id?: string
          lamports: number
          rank: number
          user_id: string
          wallet_address: string
          weighted_volume?: number
        }
        Update: {
          batch_id?: string
          id?: string
          lamports?: number
          rank?: number
          user_id?: string
          wallet_address?: string
          weighted_volume?: number
        }
        Relationships: [
          {
            foreignKeyName: "reward_payout_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "reward_payout_batches"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_bundle_items: {
        Row: {
          bundle_id: string
          created_at: string
          id: string
          item_id: string
        }
        ComputedFields: never
        Insert: {
          bundle_id: string
          created_at?: string
          id?: string
          item_id: string
        }
        Update: {
          bundle_id?: string
          created_at?: string
          id?: string
          item_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_bundle_items_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "shop_bundles"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_bundle_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "shop_items"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_bundle_purchases: {
        Row: {
          bundle_id: string
          currency: string | null
          id: string
          price_paid: number
          purchased_at: string
          tx_hash: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          bundle_id: string
          currency?: string | null
          id?: string
          price_paid: number
          purchased_at?: string
          tx_hash?: string | null
          user_id: string
        }
        Update: {
          bundle_id?: string
          currency?: string | null
          id?: string
          price_paid?: number
          purchased_at?: string
          tx_hash?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_bundle_purchases_bundle_id_fkey"
            columns: ["bundle_id"]
            isOneToOne: false
            referencedRelation: "shop_bundles"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_bundles: {
        Row: {
          bundle_price: number
          bundle_price_sol: number | null
          created_at: string
          created_by: string | null
          currency: string | null
          description: string | null
          discount_percent: number
          expires_at: string | null
          id: string
          image_url: string | null
          is_active: boolean
          is_limited_time: boolean
          name: string
          original_price: number
          starts_at: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          bundle_price?: number
          bundle_price_sol?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          description?: string | null
          discount_percent?: number
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_limited_time?: boolean
          name: string
          original_price?: number
          starts_at?: string | null
          updated_at?: string
        }
        Update: {
          bundle_price?: number
          bundle_price_sol?: number | null
          created_at?: string
          created_by?: string | null
          currency?: string | null
          description?: string | null
          discount_percent?: number
          expires_at?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          is_limited_time?: boolean
          name?: string
          original_price?: number
          starts_at?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      shop_item_contents: {
        Row: {
          arweave_uri: string | null
          created_at: string
          display_order: number
          file_url: string
          id: string
          item_id: string
          metadata_uri: string | null
          name: string
        }
        ComputedFields: never
        Insert: {
          arweave_uri?: string | null
          created_at?: string
          display_order?: number
          file_url: string
          id?: string
          item_id: string
          metadata_uri?: string | null
          name: string
        }
        Update: {
          arweave_uri?: string | null
          created_at?: string
          display_order?: number
          file_url?: string
          id?: string
          item_id?: string
          metadata_uri?: string | null
          name?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_item_contents_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "shop_items"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_items: {
        Row: {
          category: string
          collection_address: string | null
          collection_id: string | null
          created_at: string
          creator_id: string
          creator_type: string
          currency: string | null
          description: string | null
          id: string
          image_url: string | null
          is_active: boolean
          max_editions: number | null
          mint_authority: string | null
          name: string
          price_mon: number
          price_sol: number | null
          required_collection_id: string | null
          tier: string
          total_sales: number
          tree_address: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string
          collection_address?: string | null
          collection_id?: string | null
          created_at?: string
          creator_id: string
          creator_type?: string
          currency?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_editions?: number | null
          mint_authority?: string | null
          name: string
          price_mon?: number
          price_sol?: number | null
          required_collection_id?: string | null
          tier?: string
          total_sales?: number
          tree_address?: string | null
          updated_at?: string
        }
        Update: {
          category?: string
          collection_address?: string | null
          collection_id?: string | null
          created_at?: string
          creator_id?: string
          creator_type?: string
          currency?: string | null
          description?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean
          max_editions?: number | null
          mint_authority?: string | null
          name?: string
          price_mon?: number
          price_sol?: number | null
          required_collection_id?: string | null
          tier?: string
          total_sales?: number
          tree_address?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_items_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "shop_items_required_collection_id_fkey"
            columns: ["required_collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      shop_purchases: {
        Row: {
          creator_claimed: boolean
          creator_claimed_at: string | null
          currency: string | null
          delivery_results: Json | null
          delivery_status: string
          from_address: string | null
          id: string
          item_id: string
          metadata: Json | null
          payment_signature: string | null
          price_paid: number
          purchased_at: string
          tx_hash: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          creator_claimed?: boolean
          creator_claimed_at?: string | null
          currency?: string | null
          delivery_results?: Json | null
          delivery_status?: string
          from_address?: string | null
          id?: string
          item_id: string
          metadata?: Json | null
          payment_signature?: string | null
          price_paid: number
          purchased_at?: string
          tx_hash?: string | null
          user_id: string
        }
        Update: {
          creator_claimed?: boolean
          creator_claimed_at?: string | null
          currency?: string | null
          delivery_results?: Json | null
          delivery_status?: string
          from_address?: string | null
          id?: string
          item_id?: string
          metadata?: Json | null
          payment_signature?: string | null
          price_paid?: number
          purchased_at?: string
          tx_hash?: string | null
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "shop_purchases_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "shop_items"
            referencedColumns: ["id"]
          },
        ]
      }
      site_assets: {
        Row: {
          asset_key: string
          asset_type: string
          asset_url: string
          created_at: string
          description: string | null
          id: string
          page: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          asset_key: string
          asset_type?: string
          asset_url: string
          created_at?: string
          description?: string | null
          id?: string
          page?: string
          updated_at?: string
        }
        Update: {
          asset_key?: string
          asset_type?: string
          asset_url?: string
          created_at?: string
          description?: string | null
          id?: string
          page?: string
          updated_at?: string
        }
        Relationships: []
      }
      streak_challenges: {
        Row: {
          accepted_at: string | null
          challenged_id: string
          challenged_streak: number
          challenger_id: string
          challenger_streak: number
          created_at: string
          duration_days: number
          end_date: string | null
          id: string
          start_date: string
          status: string
          updated_at: string
          winner_id: string | null
        }
        ComputedFields: never
        Insert: {
          accepted_at?: string | null
          challenged_id: string
          challenged_streak?: number
          challenger_id: string
          challenger_streak?: number
          created_at?: string
          duration_days?: number
          end_date?: string | null
          id?: string
          start_date?: string
          status?: string
          updated_at?: string
          winner_id?: string | null
        }
        Update: {
          accepted_at?: string | null
          challenged_id?: string
          challenged_streak?: number
          challenger_id?: string
          challenger_streak?: number
          created_at?: string
          duration_days?: number
          end_date?: string | null
          id?: string
          start_date?: string
          status?: string
          updated_at?: string
          winner_id?: string | null
        }
        Relationships: []
      }
      stream_analytics: {
        Row: {
          chat_messages: number
          concurrent_viewers: number
          id: string
          new_followers: number
          recorded_at: string
          stream_id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          chat_messages?: number
          concurrent_viewers?: number
          id?: string
          new_followers?: number
          recorded_at?: string
          stream_id: string
          user_id: string
        }
        Update: {
          chat_messages?: number
          concurrent_viewers?: number
          id?: string
          new_followers?: number
          recorded_at?: string
          stream_id?: string
          user_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "stream_analytics_stream_id_fkey"
            columns: ["stream_id"]
            isOneToOne: false
            referencedRelation: "streams"
            referencedColumns: ["id"]
          },
        ]
      }
      stream_chat_messages: {
        Row: {
          created_at: string
          id: string
          message: string
          message_type: string
          playback_id: string
          sticker_item_id: string | null
          sticker_name: string | null
          sticker_url: string | null
          user_id: string
          username: string
          wallet_address: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          message: string
          message_type?: string
          playback_id: string
          sticker_item_id?: string | null
          sticker_name?: string | null
          sticker_url?: string | null
          user_id: string
          username: string
          wallet_address?: string | null
        }
        Update: {
          created_at?: string
          id?: string
          message?: string
          message_type?: string
          playback_id?: string
          sticker_item_id?: string | null
          sticker_name?: string | null
          sticker_url?: string | null
          user_id?: string
          username?: string
          wallet_address?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "stream_chat_messages_sticker_item_id_fkey"
            columns: ["sticker_item_id"]
            isOneToOne: false
            referencedRelation: "shop_items"
            referencedColumns: ["id"]
          },
        ]
      }
      stream_keys: {
        Row: {
          created_at: string
          id: string
          is_active: boolean
          name: string
          stream_key: string
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          stream_key?: string
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          stream_key?: string
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      streamer_applications: {
        Row: {
          admin_notes: string | null
          content_type: string
          created_at: string | null
          display_name: string
          email: string
          id: string
          motivation: string | null
          platform_links: string[]
          reviewed_at: string | null
          reviewed_by: string | null
          schedule_description: string | null
          social_links: Json | null
          status: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          admin_notes?: string | null
          content_type: string
          created_at?: string | null
          display_name: string
          email: string
          id?: string
          motivation?: string | null
          platform_links?: string[]
          reviewed_at?: string | null
          reviewed_by?: string | null
          schedule_description?: string | null
          social_links?: Json | null
          status?: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          admin_notes?: string | null
          content_type?: string
          created_at?: string | null
          display_name?: string
          email?: string
          id?: string
          motivation?: string | null
          platform_links?: string[]
          reviewed_at?: string | null
          reviewed_by?: string | null
          schedule_description?: string | null
          social_links?: Json | null
          status?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      streamer_profiles: {
        Row: {
          avatar_url: string | null
          banner_url: string | null
          bio: string | null
          categories: string[] | null
          created_at: string
          display_name: string | null
          id: string
          is_verified: boolean
          payout_wallet_address: string | null
          playlist_ids: string[] | null
          preferred_currency: string | null
          schedule: Json | null
          social_discord: string | null
          social_instagram: string | null
          social_tiktok: string | null
          social_twitter: string | null
          social_youtube: string | null
          sol_wallet_address: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string | null
          categories?: string[] | null
          created_at?: string
          display_name?: string | null
          id?: string
          is_verified?: boolean
          payout_wallet_address?: string | null
          playlist_ids?: string[] | null
          preferred_currency?: string | null
          schedule?: Json | null
          social_discord?: string | null
          social_instagram?: string | null
          social_tiktok?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          sol_wallet_address?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string | null
          categories?: string[] | null
          created_at?: string
          display_name?: string | null
          id?: string
          is_verified?: boolean
          payout_wallet_address?: string | null
          playlist_ids?: string[] | null
          preferred_currency?: string | null
          schedule?: Json | null
          social_discord?: string | null
          social_instagram?: string | null
          social_tiktok?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          sol_wallet_address?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      streams: {
        Row: {
          category: string | null
          created_at: string
          duration_seconds: number | null
          ended_at: string | null
          id: string
          is_live: boolean
          peak_viewers: number
          scheduled_at: string | null
          started_at: string
          stream_key_id: string | null
          thumbnail_url: string | null
          title: string
          total_views: number
          user_id: string
          youtube_video_id: string | null
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          is_live?: boolean
          peak_viewers?: number
          scheduled_at?: string | null
          started_at?: string
          stream_key_id?: string | null
          thumbnail_url?: string | null
          title?: string
          total_views?: number
          user_id: string
          youtube_video_id?: string | null
        }
        Update: {
          category?: string | null
          created_at?: string
          duration_seconds?: number | null
          ended_at?: string | null
          id?: string
          is_live?: boolean
          peak_viewers?: number
          scheduled_at?: string | null
          started_at?: string
          stream_key_id?: string | null
          thumbnail_url?: string | null
          title?: string
          total_views?: number
          user_id?: string
          youtube_video_id?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "streams_stream_key_id_fkey"
            columns: ["stream_key_id"]
            isOneToOne: false
            referencedRelation: "stream_keys"
            referencedColumns: ["id"]
          },
        ]
      }
      testimonials: {
        Row: {
          avatar_url: string | null
          content: string
          created_at: string
          created_by: string | null
          display_order: number
          handle: string
          id: string
          is_active: boolean
          likes: number
          retweets: number
          tweet_url: string | null
          updated_at: string
          username: string
          verified: boolean
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          content: string
          created_at?: string
          created_by?: string | null
          display_order?: number
          handle: string
          id?: string
          is_active?: boolean
          likes?: number
          retweets?: number
          tweet_url?: string | null
          updated_at?: string
          username: string
          verified?: boolean
        }
        Update: {
          avatar_url?: string | null
          content?: string
          created_at?: string
          created_by?: string | null
          display_order?: number
          handle?: string
          id?: string
          is_active?: boolean
          likes?: number
          retweets?: number
          tweet_url?: string | null
          updated_at?: string
          username?: string
          verified?: boolean
        }
        Relationships: []
      }
      token_transactions: {
        Row: {
          amount: number
          created_at: string
          id: string
          reference_id: string | null
          transaction_type: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          id?: string
          reference_id?: string | null
          transaction_type: string
          user_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          id?: string
          reference_id?: string | null
          transaction_type?: string
          user_id?: string
        }
        Relationships: []
      }
      user_nonces: {
        Row: {
          nonce: number
          updated_at: string
          user_address: string
        }
        ComputedFields: never
        Insert: {
          nonce?: number
          updated_at?: string
          user_address: string
        }
        Update: {
          nonce?: number
          updated_at?: string
          user_address?: string
        }
        Relationships: []
      }
      user_payout_wallets: {
        Row: {
          created_at: string
          payout_wallet_address: string | null
          updated_at: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          payout_wallet_address?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          payout_wallet_address?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_playlists: {
        Row: {
          cover_image_url: string | null
          created_at: string | null
          description: string | null
          id: string
          is_public: boolean | null
          name: string
          updated_at: string | null
          user_id: string
        }
        ComputedFields: never
        Insert: {
          cover_image_url?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          name: string
          updated_at?: string | null
          user_id: string
        }
        Update: {
          cover_image_url?: string | null
          created_at?: string | null
          description?: string | null
          id?: string
          is_public?: boolean | null
          name?: string
          updated_at?: string | null
          user_id?: string
        }
        Relationships: []
      }
      user_profiles: {
        Row: {
          auth_user_id: string | null
          avatar_nft_mint: string | null
          avatar_source: string | null
          avatar_url: string | null
          banner_url: string | null
          bio: string | null
          categories: string[] | null
          created_at: string | null
          display_name: string | null
          id: string
          is_collector: boolean | null
          is_creator: boolean | null
          is_private: boolean
          is_streamer: boolean | null
          is_verified: boolean | null
          native_token_balance: number
          playlist_ids: string[] | null
          profile_setup_completed: boolean | null
          referred_by: string | null
          schedule: Json | null
          social_discord: string | null
          social_instagram: string | null
          social_tiktok: string | null
          social_twitter: string | null
          social_youtube: string | null
          updated_at: string | null
          user_id: string | null
          verification_attestation: string | null
          verification_attestation_network: string | null
          wallet_address: string
        }
        ComputedFields: never
        Insert: {
          auth_user_id?: string | null
          avatar_nft_mint?: string | null
          avatar_source?: string | null
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string | null
          categories?: string[] | null
          created_at?: string | null
          display_name?: string | null
          id?: string
          is_collector?: boolean | null
          is_creator?: boolean | null
          is_private?: boolean
          is_streamer?: boolean | null
          is_verified?: boolean | null
          native_token_balance?: number
          playlist_ids?: string[] | null
          profile_setup_completed?: boolean | null
          referred_by?: string | null
          schedule?: Json | null
          social_discord?: string | null
          social_instagram?: string | null
          social_tiktok?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          updated_at?: string | null
          user_id?: string | null
          verification_attestation?: string | null
          verification_attestation_network?: string | null
          wallet_address: string
        }
        Update: {
          auth_user_id?: string | null
          avatar_nft_mint?: string | null
          avatar_source?: string | null
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string | null
          categories?: string[] | null
          created_at?: string | null
          display_name?: string | null
          id?: string
          is_collector?: boolean | null
          is_creator?: boolean | null
          is_private?: boolean
          is_streamer?: boolean | null
          is_verified?: boolean | null
          native_token_balance?: number
          playlist_ids?: string[] | null
          profile_setup_completed?: boolean | null
          referred_by?: string | null
          schedule?: Json | null
          social_discord?: string | null
          social_instagram?: string | null
          social_tiktok?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          updated_at?: string | null
          user_id?: string | null
          verification_attestation?: string | null
          verification_attestation_network?: string | null
          wallet_address?: string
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
      volume_rewards: {
        Row: {
          claim_tx_hash: string | null
          claimed_at: string | null
          created_at: string
          id: string
          is_claimed: boolean
          rank: number
          reward_amount: number
          reward_period_end: string
          reward_period_start: string
          updated_at: string
          user_id: string
          weighted_volume: number
        }
        ComputedFields: never
        Insert: {
          claim_tx_hash?: string | null
          claimed_at?: string | null
          created_at?: string
          id?: string
          is_claimed?: boolean
          rank: number
          reward_amount?: number
          reward_period_end: string
          reward_period_start: string
          updated_at?: string
          user_id: string
          weighted_volume?: number
        }
        Update: {
          claim_tx_hash?: string | null
          claimed_at?: string | null
          created_at?: string
          id?: string
          is_claimed?: boolean
          rank?: number
          reward_amount?: number
          reward_period_end?: string
          reward_period_start?: string
          updated_at?: string
          user_id?: string
          weighted_volume?: number
        }
        Relationships: []
      }
      volume_tracking: {
        Row: {
          collection_id: string | null
          created_at: string
          id: string
          period_end: string
          period_start: string
          source_type: string
          tx_hash: string | null
          user_id: string | null
          verified_at: string | null
          volume_amount: number
          weight: number
          weighted_volume: number
        }
        ComputedFields: never
        Insert: {
          collection_id?: string | null
          created_at?: string
          id?: string
          period_end?: string
          period_start?: string
          source_type: string
          tx_hash?: string | null
          user_id?: string | null
          verified_at?: string | null
          volume_amount?: number
          weight?: number
          weighted_volume?: number
        }
        Update: {
          collection_id?: string | null
          created_at?: string
          id?: string
          period_end?: string
          period_start?: string
          source_type?: string
          tx_hash?: string | null
          user_id?: string | null
          verified_at?: string | null
          volume_amount?: number
          weight?: number
          weighted_volume?: number
        }
        Relationships: [
          {
            foreignKeyName: "volume_tracking_collection_id_fkey"
            columns: ["collection_id"]
            isOneToOne: false
            referencedRelation: "collections"
            referencedColumns: ["id"]
          },
        ]
      }
      waitroom_messages: {
        Row: {
          avatar_url: string | null
          content: string
          created_at: string
          display_name: string | null
          id: string
          user_id: string
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          content: string
          created_at?: string
          display_name?: string | null
          id?: string
          user_id: string
        }
        Update: {
          avatar_url?: string | null
          content?: string
          created_at?: string
          display_name?: string | null
          id?: string
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      buyback_events_public: {
        Row: {
          attempts: number | null
          chain: string | null
          confirmed_at: string | null
          executed_at: string | null
          id: string | null
          mon_spent: number | null
          program_id: string | null
          scheduled_for: string | null
          started_at: string | null
          status: string | null
          token_address: string | null
          tokens_bought: number | null
          tx_hash: string | null
        }
        ComputedFields: never
        Insert: {
          attempts?: number | null
          chain?: string | null
          confirmed_at?: string | null
          executed_at?: string | null
          id?: string | null
          mon_spent?: number | null
          program_id?: string | null
          scheduled_for?: string | null
          started_at?: string | null
          status?: string | null
          token_address?: string | null
          tokens_bought?: number | null
          tx_hash?: string | null
        }
        Update: {
          attempts?: number | null
          chain?: string | null
          confirmed_at?: string | null
          executed_at?: string | null
          id?: string | null
          mon_spent?: number | null
          program_id?: string | null
          scheduled_for?: string | null
          started_at?: string | null
          status?: string | null
          token_address?: string | null
          tokens_bought?: number | null
          tx_hash?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "buyback_events_program_id_fkey"
            columns: ["program_id"]
            isOneToOne: false
            referencedRelation: "buyback_programs"
            referencedColumns: ["id"]
          },
        ]
      }
      streamer_profiles_public: {
        Row: {
          avatar_url: string | null
          banner_url: string | null
          bio: string | null
          categories: string[] | null
          created_at: string | null
          display_name: string | null
          id: string | null
          is_verified: boolean | null
          playlist_ids: string[] | null
          preferred_currency: string | null
          schedule: Json | null
          social_discord: string | null
          social_instagram: string | null
          social_tiktok: string | null
          social_twitter: string | null
          social_youtube: string | null
          updated_at: string | null
          user_id: string | null
        }
        ComputedFields: never
        Insert: {
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string | null
          categories?: string[] | null
          created_at?: string | null
          display_name?: string | null
          id?: string | null
          is_verified?: boolean | null
          playlist_ids?: string[] | null
          preferred_currency?: string | null
          schedule?: Json | null
          social_discord?: string | null
          social_instagram?: string | null
          social_tiktok?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Update: {
          avatar_url?: string | null
          banner_url?: string | null
          bio?: string | null
          categories?: string[] | null
          created_at?: string | null
          display_name?: string | null
          id?: string | null
          is_verified?: boolean | null
          playlist_ids?: string[] | null
          preferred_currency?: string | null
          schedule?: Json | null
          social_discord?: string | null
          social_instagram?: string | null
          social_tiktok?: string | null
          social_twitter?: string | null
          social_youtube?: string | null
          updated_at?: string | null
          user_id?: string | null
        }
        Relationships: []
      }
    }
    Functions: {
      admin_ban_user: {
        Args: { expires_at?: string; reason: string; target_user_id: string }
        Returns: undefined
      }
      admin_export_whitelist_wallets: {
        Args: { p_after?: string; p_limit?: number }
        Returns: {
          claim_status: string
          profile_id: string
          registered_at: string
          wallet_address: string
        }[]
      }
      admin_hard_delete_collection: {
        Args: { p_collection_id: string }
        Returns: undefined
      }
      admin_list_shop_files: {
        Args: { limit_count?: number }
        Returns: {
          access: Json
          file_path: string
          item_id: string
          item_name: string
          mime_type: string
          object_id: string
          size_bytes: number
          uploaded_at: string
          uploader_id: string
          uploader_name: string
          uploader_wallet: string
        }[]
      }
      admin_revoke_user_role: {
        Args: {
          reason?: string
          revoke_role: Database["public"]["Enums"]["app_role"]
          target_user_id: string
        }
        Returns: undefined
      }
      admin_search_users: {
        Args: { limit_count?: number; query_text: string }
        Returns: {
          avatar_url: string
          created_at: string
          display_name: string
          is_banned: boolean
          is_creator: boolean
          is_streamer: boolean
          is_verified: boolean
          roles: string[]
          user_id: string
          wallet_address: string
        }[]
      }
      admin_set_user_role: {
        Args: {
          new_role: Database["public"]["Enums"]["app_role"]
          reason?: string
          target_user_id: string
        }
        Returns: undefined
      }
      admin_unban_user: {
        Args: { reason?: string; target_user_id: string }
        Returns: undefined
      }
      admin_update_profile: {
        Args: { patch: Json; reason?: string; target_user_id: string }
        Returns: undefined
      }
      claim_next_buyback: {
        Args: Record<PropertyKey, never>
        Returns: {
          attempts: number
          chain: string | null
          confirmed_at: string | null
          error: string | null
          executed_at: string
          id: string
          idempotency_key: string | null
          mon_spent: number | null
          program_id: string | null
          requested_by: string | null
          scheduled_for: string
          started_at: string | null
          status: string
          token_address: string | null
          tokens_bought: number
          trigger_volume: number | null
          tx_hash: string | null
        }[]
        SetofOptions: {
          from: "*"
          to: "buyback_events"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      complete_buyback_event: {
        Args: { p_event_id: string; p_tokens_bought: number; p_tx_hash: string }
        Returns: undefined
      }
      create_reward_payout_batch: {
        Args: {
          p_created_by: string
          p_items: Json
          p_network: string
          p_period_end: string
          p_period_start: string
        }
        Returns: string
      }
      current_profile_id: { Args: Record<PropertyKey, never>; Returns: string }
      fail_buyback_event: {
        Args: { p_error: string; p_event_id: string }
        Returns: undefined
      }
      get_admin_audit_feed: {
        Args: { limit_count?: number }
        Returns: {
          action: string
          admin_id: string
          created_at: string
          id: string
          metadata: Json
          reason: string
          source: string
          target_user_id: string
        }[]
      }
      get_collection_supporters: {
        Args: { collection_id: string; limit_count?: number }
        Returns: {
          avatar_url: string
          display_name: string
          nfts_owned: number
          supporter_user_id: string
          total_spend_sol: number
          wallet_address: string
        }[]
      }
      get_dashboard_analytics: {
        Args: { target_user_id: string }
        Returns: Json
      }
      get_launchpad_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_my_creator_beta_application: {
        Args: Record<PropertyKey, never>
        Returns: {
          content_type: string
          created_at: string
          display_name: string
          email: string
          id: string
          interview_room_id: string
          interview_scheduled_at: string
          motivation: string
          portfolio_urls: string[]
          reviewed_at: string
          social_links: Json
          status: string
          updated_at: string
          user_id: string
        }[]
      }
      get_my_profile: {
        Args: Record<PropertyKey, never>
        Returns: {
          auth_user_id: string | null
          avatar_nft_mint: string | null
          avatar_source: string | null
          avatar_url: string | null
          banner_url: string | null
          bio: string | null
          categories: string[] | null
          created_at: string | null
          display_name: string | null
          id: string
          is_collector: boolean | null
          is_creator: boolean | null
          is_private: boolean
          is_streamer: boolean | null
          is_verified: boolean | null
          native_token_balance: number
          playlist_ids: string[] | null
          profile_setup_completed: boolean | null
          referred_by: string | null
          schedule: Json | null
          social_discord: string | null
          social_instagram: string | null
          social_tiktok: string | null
          social_twitter: string | null
          social_youtube: string | null
          updated_at: string | null
          user_id: string | null
          verification_attestation: string | null
          verification_attestation_network: string | null
          wallet_address: string
        }[]
        SetofOptions: {
          from: "*"
          to: "user_profiles"
          isOneToOne: false
          isSetofReturn: true
        }
      }
      get_my_streamer_application: {
        Args: Record<PropertyKey, never>
        Returns: {
          content_type: string
          created_at: string
          display_name: string
          email: string
          id: string
          motivation: string
          platform_links: string[]
          reviewed_at: string
          schedule_description: string
          social_links: Json
          status: string
          updated_at: string
          user_id: string
        }[]
      }
      get_platform_stats: { Args: Record<PropertyKey, never>; Returns: Json }
      get_profile_activity_feed: {
        Args: {
          before_ts?: string
          filter?: string
          limit_count?: number
          target_user_id: string
        }
        Returns: {
          actor_address: string
          actor_avatar: string
          actor_id: string
          actor_name: string
          amount: number
          created_at: string
          id: string
          kind: string
          message: string
          target_id: string
          target_image: string
          target_label: string
        }[]
      }
      get_profile_id_by_wallet: {
        Args: { wallet_addr: string }
        Returns: string
      }
      get_profile_social_counts: {
        Args: { target_user_id: string }
        Returns: Json
      }
      get_proposal_vote_tally: {
        Args: { p_proposal_id: string }
        Returns: {
          support: number
          total_weight: number
          vote_count: number
        }[]
      }
      get_referral_leaderboard: {
        Args: { limit_count?: number }
        Returns: {
          avatar_url: string
          display_name: string
          is_me: boolean
          rank_position: number
          referral_count: number
        }[]
      }
      get_top_collections_stats: {
        Args: Record<PropertyKey, never>
        Returns: Json
      }
      get_top_supporters: {
        Args: { limit_count?: number; target_user_id: string }
        Returns: {
          avatar_url: string
          display_name: string
          nft_spend_sol: number
          supporter_user_id: string
          tier: string
          tips_sol: number
          total_score: number
          wallet_address: string
        }[]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      is_user_banned: { Args: { _user_id: string }; Returns: boolean }
      promote_to_creator: {
        Args: { p_application_id: string }
        Returns: undefined
      }
      queue_buyback: {
        Args: {
          p_amount: number
          p_idempotency_key?: string
          p_program_id: string
          p_scheduled_for?: string
        }
        Returns: string
      }
      record_verified_raffle_entry: {
        Args: {
          p_raffle_id: string
          p_ticket_count: number
          p_tx_hash?: string
          p_user_id: string
        }
        Returns: string
      }
      resolve_referral_code: { Args: { p_code: string }; Returns: string }
      reward_leaderboard: {
        Args: { p_limit: number; p_since: string }
        Returns: {
          trades: number
          user_id: string
          wallet_address: string
          weighted_volume: number
        }[]
      }
      settle_reward_payout_batch: {
        Args: { p_batch_id: string }
        Returns: boolean
      }
      wallet_owns_profile: {
        Args: { profile_uuid: string; wallet_addr: string }
        Returns: boolean
      }
    }
    Enums: {
      app_role: "admin" | "moderator" | "user" | "buyback_operator"
      moderation_content_type:
        | "text"
        | "image"
        | "collection_name"
        | "collection_description"
        | "trait_name"
        | "comment"
      moderation_reason:
        | "nsfw"
        | "violence"
        | "hate_speech"
        | "spam"
        | "harassment"
        | "illegal"
        | "other"
        | "clean"
      moderation_status:
        | "pending"
        | "approved"
        | "rejected"
        | "auto_rejected"
        | "auto_approved"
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
      app_role: ["admin", "moderator", "user", "buyback_operator"],
      moderation_content_type: [
        "text",
        "image",
        "collection_name",
        "collection_description",
        "trait_name",
        "comment",
      ],
      moderation_reason: [
        "nsfw",
        "violence",
        "hate_speech",
        "spam",
        "harassment",
        "illegal",
        "other",
        "clean",
      ],
      moderation_status: [
        "pending",
        "approved",
        "rejected",
        "auto_rejected",
        "auto_approved",
      ],
    },
  },
} as const
