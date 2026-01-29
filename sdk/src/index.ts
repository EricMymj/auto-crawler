import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { io, Socket } from 'socket.io-client';
import { EventEmitter } from 'eventemitter3';
import {
  ClientConfig,
  Profile,
  Campaign,
  Submission,
  CreateProfileDto,
  UpdateProfileDto,
  CreateCampaignDto,
  CreateSubmissionDto,
  ApiResponse,
  ProfileListParams,
  CampaignListParams,
  SubmissionListParams,
  SubmissionUpdate,
  BatchResult,
  WebhookConfig
} from './types';

export * from './types';

export class AutomationSDK extends EventEmitter {
  private api: AxiosInstance;
  private socket: Socket | null = null;
  private config: Required<ClientConfig>;
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;

  constructor(config: ClientConfig) {
    super();

    // Apply defaults to config
    this.config = {
      apiUrl: 'https://api.automation.io',
      websocketUrl: 'wss://api.automation.io',
      timeout: 30000,
      retryAttempts: 3,
      retryDelay: 1000,
      ...config
    };

    // Initialize Axios instance
    this.api = axios.create({
      baseURL: this.config.apiUrl,
      timeout: this.config.timeout,
      headers: {
        'X-API-Key': this.config.apiKey,
        'Content-Type': 'application/json',
        'SDK-Version': '1.0.0'
      }
    });

    this.setupInterceptors();
  }

  /**
   * Profile Management Methods
   */
  public profiles = {
    /**
     * List all profiles
     */
    list: (params?: ProfileListParams) =>
      this.request<Profile[]>('/profiles', { params }),

    /**
     * Get a specific profile
     */
    get: (id: string) =>
      this.request<Profile>(`/profiles/${id}`),

    /**
     * Create a new profile
     */
    create: (data: CreateProfileDto) =>
      this.request<Profile>('/profiles', { method: 'POST', data }),

    /**
     * Update an existing profile
     */
    update: (id: string, data: UpdateProfileDto) =>
      this.request<Profile>(`/profiles/${id}`, { method: 'PUT', data }),

    /**
     * Delete a profile
     */
    delete: (id: string) =>
      this.request<void>(`/profiles/${id}`, { method: 'DELETE' }),

    /**
     * Sync profile with cloud
     */
    sync: (id: string) =>
      this.request<{ success: boolean; syncedAt: Date }>(`/profiles/${id}/sync`, { method: 'POST' }),

    /**
     * Import profiles from file
     */
    import: (profiles: CreateProfileDto[]) =>
      this.request<{ imported: number; failed: number; errors?: string[] }>('/profiles/import', {
        method: 'POST',
        data: { profiles }
      }),

    /**
     * Export profiles
     */
    export: (ids?: string[]) =>
      this.request<Profile[]>('/profiles/export', {
        method: 'POST',
        data: { ids }
      })
  };

  /**
   * Campaign Management Methods
   */
  public campaigns = {
    /**
     * List campaigns
     */
    list: (params?: CampaignListParams) =>
      this.request<Campaign[]>('/campaigns', { params }),

    /**
     * Get campaign details
     */
    get: (id: string) =>
      this.request<Campaign>(`/campaigns/${id}`),

    /**
     * Create a new campaign
     */
    create: (data: CreateCampaignDto) =>
      this.request<Campaign>('/campaigns', { method: 'POST', data }),

    /**
     * Update campaign
     */
    update: (id: string, data: Partial<CreateCampaignDto>) =>
      this.request<Campaign>(`/campaigns/${id}`, { method: 'PUT', data }),

    /**
     * Delete campaign
     */
    delete: (id: string) =>
      this.request<void>(`/campaigns/${id}`, { method: 'DELETE' }),

    /**
     * Start a campaign
     */
    start: (id: string) =>
      this.request<{ status: string; startedAt: Date }>(`/campaigns/${id}/start`, { method: 'POST' }),

    /**
     * Pause a campaign
     */
    pause: (id: string) =>
      this.request<{ status: string; pausedAt: Date }>(`/campaigns/${id}/pause`, { method: 'POST' }),

    /**
     * Get campaign status
     */
    status: (id: string) =>
      this.request<{
        status: string;
        progress: number;
        completed: number;
        failed: number;
        total: number;
      }>(`/campaigns/${id}/status`),

    /**
     * Get campaign analytics
     */
    analytics: (id: string) =>
      this.request<{
        successRate: number;
        avgDuration: number;
        platformBreakdown: Record<string, number>;
      }>(`/campaigns/${id}/analytics`)
  };

  /**
   * Submission Management Methods
   */
  public submissions = {
    /**
     * Create a new submission
     */
    create: (data: CreateSubmissionDto) =>
      this.request<Submission>('/submissions', { method: 'POST', data }),

    /**
     * Get submission details
     */
    get: (id: string) =>
      this.request<Submission>(`/submissions/${id}`),

    /**
     * List submissions
     */
    list: (params?: SubmissionListParams) =>
      this.request<Submission[]>('/submissions', { params }),

    /**
     * Get submission logs
     */
    logs: (id: string) =>
      this.request<Array<{
        timestamp: Date;
        level: 'info' | 'warning' | 'error';
        message: string;
      }>>(`/submissions/${id}/logs`),

    /**
     * Retry a failed submission
     */
    retry: (id: string) =>
      this.request<Submission>(`/submissions/${id}/retry`, { method: 'POST' }),

    /**
     * Cancel a submission
     */
    cancel: (id: string) =>
      this.request<{ success: boolean }>(`/submissions/${id}/cancel`, { method: 'POST' }),

    /**
     * Track submission progress in real-time
     */
    track: (submissionId: string, callback: (update: SubmissionUpdate) => void) => {
      this.connectWebSocket();

      this.socket?.emit('subscribe-submission', submissionId);
      this.on(`submission-${submissionId}`, callback);

      // Return unsubscribe function
      return () => {
        this.socket?.emit('unsubscribe-submission', submissionId);
        this.off(`submission-${submissionId}`, callback);
      };
    }
  };

  /**
   * Batch Operations
   */
  public batch = {
    /**
     * Submit multiple items at once
     */
    submitMultiple: (submissions: CreateSubmissionDto[]) =>
      this.request<BatchResult>('/batch/submissions', {
        method: 'POST',
        data: { submissions }
      }),

    /**
     * Create and start a campaign
     */
    createAndStartCampaign: async (campaign: CreateCampaignDto) => {
      const created = await this.campaigns.create(campaign);
      await this.campaigns.start(created.id);

      return this.campaigns.track(created.id, (update) => {
        this.emit('campaign-progress', { campaignId: created.id, ...update });
      });
    },

    /**
     * Bulk profile operations
     */
    profiles: {
      create: (profiles: CreateProfileDto[]) =>
        this.request<BatchResult>('/batch/profiles', {
          method: 'POST',
          data: { profiles }
        }),

      delete: (ids: string[]) =>
        this.request<BatchResult>('/batch/profiles/delete', {
          method: 'POST',
          data: { ids }
        })
    }
  };

  /**
   * Webhook Management
   */
  public webhooks = {
    /**
     * List webhooks
     */
    list: () =>
      this.request<WebhookConfig[]>('/webhooks'),

    /**
     * Create webhook
     */
    create: (config: Omit<WebhookConfig, 'id'>) =>
      this.request<WebhookConfig>('/webhooks', { method: 'POST', data: config }),

    /**
     * Update webhook
     */
    update: (id: string, config: Partial<WebhookConfig>) =>
      this.request<WebhookConfig>(`/webhooks/${id}`, { method: 'PUT', data: config }),

    /**
     * Delete webhook
     */
    delete: (id: string) =>
      this.request<void>(`/webhooks/${id}`, { method: 'DELETE' }),

    /**
     * Test webhook
     */
    test: (id: string) =>
      this.request<{ success: boolean; response?: any }>(`/webhooks/${id}/test`, { method: 'POST' })
  };

  /**
   * Analytics Methods
   */
  public analytics = {
    /**
     * Get usage statistics
     */
    usage: (period: '24h' | '7d' | '30d' = '30d') =>
      this.request<{
        requests: number;
        submissions: number;
        profiles: number;
        campaigns: number;
      }>('/analytics/usage', { params: { period } }),

    /**
     * Get platform statistics
     */
    platforms: () =>
      this.request<Array<{
        platform: string;
        submissions: number;
        successRate: number;
        avgDuration: number;
      }>>('/analytics/platforms'),

    /**
     * Get success rates
     */
    successRates: (period: '24h' | '7d' | '30d' = '7d') =>
      this.request<{
        overall: number;
        byPlatform: Record<string, number>;
        trend: Array<{ date: string; rate: number }>;
      }>('/analytics/success-rates', { params: { period } })
  };

  /**
   * API Key Management
   */
  public apiKeys = {
    /**
     * List API keys
     */
    list: () =>
      this.request<Array<{
        id: string;
        name: string;
        lastUsed: Date;
        created: Date;
      }>>('/api-keys'),

    /**
     * Generate new API key
     */
    generate: (name: string) =>
      this.request<{ id: string; key: string; name: string }>('/api-keys/generate', {
        method: 'POST',
        data: { name }
      }),

    /**
     * Revoke API key
     */
    revoke: (id: string) =>
      this.request<void>(`/api-keys/${id}`, { method: 'DELETE' })
  };

  /**
   * Setup Axios interceptors for retry logic
   */
  private setupInterceptors(): void {
    // Response interceptor for retry logic
    this.api.interceptors.response.use(
      response => response,
      async error => {
        const originalRequest = error.config;

        if (!originalRequest._retry && originalRequest._retryCount < this.config.retryAttempts) {
          originalRequest._retry = true;
          originalRequest._retryCount = (originalRequest._retryCount || 0) + 1;

          await this.delay(this.config.retryDelay * originalRequest._retryCount);

          return this.api(originalRequest);
        }

        return Promise.reject(error);
      }
    );
  }

  /**
   * Connect to WebSocket for real-time updates
   */
  private connectWebSocket(): void {
    if (this.socket?.connected) return;

    this.socket = io(this.config.websocketUrl, {
      auth: { apiKey: this.config.apiKey },
      reconnection: true,
      reconnectionAttempts: this.maxReconnectAttempts,
      reconnectionDelay: 1000,
      reconnectionDelayMax: 5000
    });

    this.socket.on('connect', () => {
      this.reconnectAttempts = 0;
      this.emit('connected');
    });

    this.socket.on('disconnect', () => {
      this.emit('disconnected');
    });

    this.socket.on('error', (error) => {
      this.emit('error', error);
    });

    // Handle real-time updates
    this.socket.on('submission-update', (data) => {
      this.emit(`submission-${data.submissionId}`, data);
    });

    this.socket.on('campaign-update', (data) => {
      this.emit(`campaign-${data.campaignId}`, data);
    });
  }

  /**
   * Helper method for API requests
   */
  private async request<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    try {
      const response = await this.api.request<ApiResponse<T>>({
        url,
        ...config
      });

      if (response.data.success === false) {
        throw new Error(response.data.error || 'Request failed');
      }

      return response.data.data;
    } catch (error: any) {
      if (error.response) {
        const message = error.response.data?.error || error.response.statusText;
        throw new Error(`API Error (${error.response.status}): ${message}`);
      } else if (error.request) {
        throw new Error('Network error: No response from server');
      } else {
        throw error;
      }
    }
  }

  /**
   * Utility: Delay helper
   */
  private delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
  }

  /**
   * Cleanup resources
   */
  public destroy(): void {
    this.socket?.disconnect();
    this.removeAllListeners();
  }

  /**
   * Check API health
   */
  public async health(): Promise<{ status: string; version: string }> {
    return this.request('/health');
  }
}