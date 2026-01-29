/**
 * Supabase configuration and client setup
 */

import { createClient, SupabaseClient } from '@supabase/supabase-js';
import * as dotenv from 'dotenv';

dotenv.config();

// Supabase configuration from environment variables
export const SUPABASE_URL = process.env.SUPABASE_URL || '';
export const SUPABASE_ANON_KEY = process.env.SUPABASE_ANON_KEY || '';
export const SUPABASE_SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || '';

// Database types
export interface Database {
  public: {
    Tables: {
      profiles: {
        Row: {
          id: string;
          user_id: string;
          name: string;
          platform: 'google' | 'x' | 'github' | 'facebook' | 'linkedin';
          email: string | null;
          status: 'active' | 'expired' | 'needs_login' | 'rate_limited';
          browser_data_url: string | null;
          session_metadata: any | null;
          settings: any | null;
          usage_count: number;
          last_used: string | null;
          last_verified: string | null;
          created_at: string;
          updated_at: string;
          shared_with: string[] | null;
          organization_id: string | null;
        };
        Insert: Omit<Database['public']['Tables']['profiles']['Row'], 'created_at' | 'updated_at'>;
        Update: Partial<Database['public']['Tables']['profiles']['Insert']>;
      };
      browser_contexts: {
        Row: {
          id: string;
          profile_id: string;
          cookies: any | null;
          local_storage: any | null;
          session_storage: any | null;
          encrypted_data: string | null;
          compression_type: 'gzip' | 'brotli' | null;
          size_bytes: number | null;
          expires_at: string | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['browser_contexts']['Row'], 'created_at' | 'updated_at'>;
        Update: Partial<Database['public']['Tables']['browser_contexts']['Insert']>;
      };
      profile_health_logs: {
        Row: {
          id: string;
          profile_id: string;
          is_healthy: boolean;
          auth_status: 'authenticated' | 'unauthenticated' | 'unknown';
          cookies_valid: boolean;
          session_valid: boolean;
          issues: string[] | null;
          checked_at: string;
        };
        Insert: Omit<Database['public']['Tables']['profile_health_logs']['Row'], 'id'>;
        Update: Partial<Database['public']['Tables']['profile_health_logs']['Insert']>;
      };
      organizations: {
        Row: {
          id: string;
          name: string;
          owner_id: string;
          members: string[];
          settings: any | null;
          created_at: string;
          updated_at: string;
        };
        Insert: Omit<Database['public']['Tables']['organizations']['Row'], 'created_at' | 'updated_at'>;
        Update: Partial<Database['public']['Tables']['organizations']['Insert']>;
      };
      usage_logs: {
        Row: {
          id: string;
          profile_id: string;
          user_id: string;
          action: string;
          project_data: any | null;
          success: boolean;
          error_message: string | null;
          duration_ms: number | null;
          created_at: string;
        };
        Insert: Omit<Database['public']['Tables']['usage_logs']['Row'], 'id' | 'created_at'>;
        Update: Partial<Database['public']['Tables']['usage_logs']['Insert']>;
      };
    };
    Views: {
      profile_stats: {
        Row: {
          profile_id: string;
          total_uses: number;
          success_rate: number;
          avg_duration_ms: number;
          last_30_days_uses: number;
        };
      };
    };
    Functions: {
      get_shared_profiles: {
        Args: { user_id: string };
        Returns: Database['public']['Tables']['profiles']['Row'][];
      };
      clean_expired_contexts: {
        Args: {};
        Returns: number;
      };
    };
  };
}

/**
 * Create Supabase client
 */
export function createSupabaseClient(useServiceKey: boolean = false): SupabaseClient<Database> {
  if (!SUPABASE_URL) {
    throw new Error('SUPABASE_URL is required');
  }

  const key = useServiceKey ? SUPABASE_SERVICE_KEY : SUPABASE_ANON_KEY;

  if (!key) {
    throw new Error('Supabase key is required');
  }

  return createClient<Database>(SUPABASE_URL, key, {
    auth: {
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: true
    },
    global: {
      headers: {
        'x-application': 'hot100ai-automation'
      }
    }
  });
}

/**
 * Get authenticated Supabase client
 */
export async function getAuthenticatedClient(
  email?: string,
  password?: string
): Promise<SupabaseClient<Database>> {
  const client = createSupabaseClient();

  if (email && password) {
    const { data, error } = await client.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      throw new Error(`Authentication failed: ${error.message}`);
    }

    console.log('Authenticated as:', data.user?.email);
  }

  return client;
}

/**
 * Check if Supabase is configured
 */
export function isSupabaseConfigured(): boolean {
  return !!(SUPABASE_URL && SUPABASE_ANON_KEY);
}