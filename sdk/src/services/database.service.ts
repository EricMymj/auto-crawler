import { createClient, SupabaseClient } from '@supabase/supabase-js';
import crypto from 'crypto';

export interface ApiKey {
  id: string;
  user_id: string;
  name: string;
  key_hash: string;
  key_prefix: string;
  permissions: string[];
  rate_limit: number;
  usage_count: number;
  last_used: Date | null;
  expires_at: Date | null;
  is_active: boolean;
  metadata: Record<string, any>;
  created_at: Date;
  updated_at: Date;
}

export interface Submission {
  id: string;
  user_id: string;
  api_key_id: string;
  campaign_id: string | null;
  platform: string;
  profile_id: string | null;
  content: Record<string, any>;
  status: 'pending' | 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  progress: number;
  priority: number;
  attempts: number;
  max_attempts: number;
  result: Record<string, any> | null;
  error_message: string | null;
  scheduled_for: Date | null;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export interface Campaign {
  id: string;
  user_id: string;
  api_key_id: string;
  name: string;
  description: string | null;
  content: Record<string, any>;
  platforms: Record<string, any>[];
  schedule: Record<string, any>;
  status: 'draft' | 'scheduled' | 'running' | 'paused' | 'completed' | 'failed';
  template_id: string | null;
  metadata: Record<string, any>;
  started_at: Date | null;
  completed_at: Date | null;
  created_at: Date;
  updated_at: Date;
}

export class DatabaseService {
  private supabase: SupabaseClient;
  private static instance: DatabaseService;

  private constructor() {
    const supabaseUrl = process.env.SUPABASE_URL;
    const supabaseKey = process.env.SUPABASE_ANON_KEY || process.env.SUPABASE_SERVICE_KEY;

    if (!supabaseUrl || !supabaseKey) {
      throw new Error('Supabase URL and key are required');
    }

    this.supabase = createClient(supabaseUrl, supabaseKey);
  }

  static getInstance(): DatabaseService {
    if (!DatabaseService.instance) {
      DatabaseService.instance = new DatabaseService();
    }
    return DatabaseService.instance;
  }

  // API Key Management
  async validateApiKey(apiKey: string): Promise<ApiKey | null> {
    const keyHash = this.hashApiKey(apiKey);
    
    const { data, error } = await this.supabase
      .from('api_keys')
      .select('*')
      .eq('key_hash', keyHash)
      .eq('is_active', true)
      .single();

    if (error || !data) {
      return null;
    }

    // Check expiration
    if (data.expires_at && new Date(data.expires_at) < new Date()) {
      return null;
    }

    // Update last used
    await this.supabase
      .from('api_keys')
      .update({ 
        last_used: new Date().toISOString(),
        usage_count: data.usage_count + 1
      })
      .eq('id', data.id);

    return data as ApiKey;
  }

  async createApiKey(userId: string, name: string, permissions: string[] = ['*']): Promise<{ key: string; apiKey: ApiKey }> {
    const key = this.generateApiKey();
    const keyHash = this.hashApiKey(key);
    const keyPrefix = key.substring(0, 8);

    const { data, error } = await this.supabase
      .from('api_keys')
      .insert({
        user_id: userId,
        name,
        key_hash: keyHash,
        key_prefix: keyPrefix,
        permissions,
        rate_limit: 100,
        usage_count: 0,
        is_active: true,
        metadata: {}
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return { key, apiKey: data as ApiKey };
  }

  async listApiKeys(userId: string): Promise<ApiKey[]> {
    const { data, error } = await this.supabase
      .from('api_keys')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return data as ApiKey[];
  }

  async revokeApiKey(keyId: string, userId: string): Promise<void> {
    const { error } = await this.supabase
      .from('api_keys')
      .update({ is_active: false })
      .eq('id', keyId)
      .eq('user_id', userId);

    if (error) {
      throw error;
    }
  }

  // Submission Management
  async createSubmission(submission: Partial<Submission>): Promise<Submission> {
    const { data, error } = await this.supabase
      .from('submissions')
      .insert({
        ...submission,
        status: submission.status || 'pending',
        progress: submission.progress || 0,
        priority: submission.priority || 5,
        attempts: 0,
        max_attempts: 3
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data as Submission;
  }

  async updateSubmission(id: string, updates: Partial<Submission>): Promise<Submission> {
    const { data, error } = await this.supabase
      .from('submissions')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data as Submission;
  }

  async getSubmission(id: string): Promise<Submission | null> {
    const { data, error } = await this.supabase
      .from('submissions')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      return null;
    }

    return data as Submission;
  }

  async listSubmissions(userId: string, filters: any = {}): Promise<Submission[]> {
    let query = this.supabase
      .from('submissions')
      .select('*')
      .eq('user_id', userId);

    if (filters.status) {
      query = query.eq('status', filters.status);
    }

    if (filters.platform) {
      query = query.eq('platform', filters.platform);
    }

    if (filters.campaign_id) {
      query = query.eq('campaign_id', filters.campaign_id);
    }

    const { data, error } = await query
      .order('created_at', { ascending: false })
      .limit(100);

    if (error) {
      throw error;
    }

    return data as Submission[];
  }

  // Campaign Management
  async createCampaign(campaign: Partial<Campaign>): Promise<Campaign> {
    const { data, error } = await this.supabase
      .from('campaigns')
      .insert({
        ...campaign,
        status: campaign.status || 'draft',
        schedule: campaign.schedule || { type: 'immediate' },
        metadata: campaign.metadata || {}
      })
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data as Campaign;
  }

  async updateCampaign(id: string, updates: Partial<Campaign>): Promise<Campaign> {
    const { data, error } = await this.supabase
      .from('campaigns')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      throw error;
    }

    return data as Campaign;
  }

  async getCampaign(id: string): Promise<Campaign | null> {
    const { data, error } = await this.supabase
      .from('campaigns')
      .select('*')
      .eq('id', id)
      .single();

    if (error) {
      return null;
    }

    return data as Campaign;
  }

  async listCampaigns(userId: string): Promise<Campaign[]> {
    const { data, error } = await this.supabase
      .from('campaigns')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      throw error;
    }

    return data as Campaign[];
  }

  // Analytics
  async trackEvent(event: {
    user_id: string;
    api_key_id?: string;
    event_type: string;
    platform?: string;
    submission_id?: string;
    campaign_id?: string;
    metrics?: Record<string, any>;
  }): Promise<void> {
    const { error } = await this.supabase
      .from('analytics_events')
      .insert(event);

    if (error) {
      console.error('Failed to track event:', error);
    }
  }

  async trackApiUsage(usage: {
    api_key_id: string;
    endpoint: string;
    method: string;
    status_code: number;
    response_time_ms: number;
    ip_address?: string;
    user_agent?: string;
    request_body_size?: number;
    response_body_size?: number;
  }): Promise<void> {
    const { error } = await this.supabase
      .from('api_usage')
      .insert(usage);

    if (error) {
      console.error('Failed to track API usage:', error);
    }
  }

  async getAnalyticsSummary(userId: string, period: string = '30 days'): Promise<any> {
    const { data, error } = await this.supabase
      .rpc('get_analytics_summary', {
        p_user_id: userId,
        p_period: period
      });

    if (error) {
      throw error;
    }

    return data;
  }

  // Rate Limiting
  async checkRateLimit(apiKeyId: string): Promise<{ allowed: boolean; remaining: number }> {
    // Get API key with rate limit
    const { data: apiKey, error } = await this.supabase
      .from('api_keys')
      .select('rate_limit')
      .eq('id', apiKeyId)
      .single();

    if (error || !apiKey) {
      return { allowed: false, remaining: 0 };
    }

    // Count recent requests (last minute)
    const oneMinuteAgo = new Date(Date.now() - 60000).toISOString();
    const { count, error: countError } = await this.supabase
      .from('api_usage')
      .select('*', { count: 'exact', head: true })
      .eq('api_key_id', apiKeyId)
      .gte('created_at', oneMinuteAgo);

    if (countError) {
      return { allowed: false, remaining: 0 };
    }

    const used = count || 0;
    const remaining = apiKey.rate_limit - used;

    return {
      allowed: remaining > 0,
      remaining: Math.max(0, remaining)
    };
  }

  // Helper Methods
  private generateApiKey(): string {
    return 'sk_live_' + crypto.randomBytes(32).toString('hex');
  }

  private hashApiKey(key: string): string {
    return crypto.createHash('sha256').update(key).digest('hex');
  }

  // Queue Management (for future Redis replacement)
  async getNextQueuedSubmission(): Promise<Submission | null> {
    const { data, error } = await this.supabase
      .from('submissions')
      .select('*')
      .in('status', ['pending', 'queued'])
      .lte('attempts', 3)
      .order('priority', { ascending: false })
      .order('created_at', { ascending: true })
      .limit(1)
      .single();

    if (error || !data) {
      return null;
    }

    // Mark as processing
    await this.updateSubmission(data.id, {
      status: 'processing',
      started_at: new Date(),
      attempts: data.attempts + 1
    });

    return data as Submission;
  }

  async requeueSubmission(id: string, error: string): Promise<void> {
    const submission = await this.getSubmission(id);
    if (!submission) return;

    const shouldRetry = submission.attempts < submission.max_attempts;
    
    await this.updateSubmission(id, {
      status: shouldRetry ? 'queued' : 'failed',
      error_message: error,
      completed_at: shouldRetry ? null : new Date()
    });
  }

  getSupabaseClient(): SupabaseClient {
    return this.supabase;
  }
}