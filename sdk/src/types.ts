export interface ClientConfig {
  apiKey: string;
  apiUrl?: string;
  websocketUrl?: string;
  timeout?: number;
  retryAttempts?: number;
  retryDelay?: number;
}

export interface ApiResponse<T> {
  success: boolean;
  data: T;
  error?: string;
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
  };
}

export interface Profile {
  id: string;
  name: string;
  platform: Platform;
  credentials?: Record<string, any>;
  metadata?: Record<string, any>;
  isActive: boolean;
  lastUsed?: Date;
  createdAt: Date;
  updatedAt: Date;
}

export interface Campaign {
  id: string;
  name: string;
  description?: string;
  content: Content;
  platforms: PlatformTarget[];
  schedule: CampaignSchedule;
  status: CampaignStatus;
  submissions?: Submission[];
  createdAt: Date;
  updatedAt: Date;
  startedAt?: Date;
  completedAt?: Date;
}

export interface Submission {
  id: string;
  campaignId?: string;
  profileId: string;
  platform: Platform;
  content: Content;
  status: SubmissionStatus;
  progress: number;
  result?: SubmissionResult;
  error?: string;
  attempts: number;
  logs?: SubmissionLog[];
  createdAt: Date;
  updatedAt: Date;
  completedAt?: Date;
}

export interface Content {
  title: string;
  description?: string;
  url?: string;
  tags?: string[];
  images?: string[];
  customFields?: Record<string, any>;
}

export interface PlatformTarget {
  platform: Platform;
  profileIds: string[];
  enabled: boolean;
  config?: Record<string, any>;
  delay?: number;
}

export interface CampaignSchedule {
  type: 'immediate' | 'scheduled' | 'recurring';
  startTime?: Date;
  endTime?: Date;
  recurrence?: {
    frequency: 'daily' | 'weekly' | 'monthly';
    interval: number;
    daysOfWeek?: number[];
  };
}

export interface SubmissionResult {
  success: boolean;
  url?: string;
  platformId?: string;
  metadata?: Record<string, any>;
}

export interface SubmissionLog {
  timestamp: Date;
  level: 'info' | 'warning' | 'error' | 'debug';
  message: string;
  data?: any;
}

export interface SubmissionUpdate {
  submissionId: string;
  status: SubmissionStatus;
  progress: number;
  message?: string;
  error?: string;
}

export interface BatchResult {
  total: number;
  successful: number;
  failed: number;
  errors?: Array<{
    index: number;
    error: string;
  }>;
  results?: any[];
}

export interface WebhookConfig {
  id: string;
  url: string;
  events: WebhookEvent[];
  headers?: Record<string, string>;
  active: boolean;
  secret?: string;
  createdAt: Date;
  updatedAt: Date;
}

export type Platform =
  | 'hot100ai'
  | 'producthunt'
  | 'twitter'
  | 'linkedin'
  | 'reddit'
  | 'hackernews'
  | 'indiehackers'
  | 'devto'
  | 'medium'
  | 'custom';

export type CampaignStatus =
  | 'draft'
  | 'scheduled'
  | 'running'
  | 'paused'
  | 'completed'
  | 'failed';

export type SubmissionStatus =
  | 'pending'
  | 'queued'
  | 'processing'
  | 'completed'
  | 'failed'
  | 'cancelled';

export type WebhookEvent =
  | 'submission.created'
  | 'submission.completed'
  | 'submission.failed'
  | 'campaign.started'
  | 'campaign.completed'
  | 'campaign.failed'
  | 'profile.created'
  | 'profile.updated'
  | 'profile.deleted';

// DTOs (Data Transfer Objects)
export interface CreateProfileDto {
  name: string;
  platform: Platform;
  credentials?: Record<string, any>;
  metadata?: Record<string, any>;
}

export interface UpdateProfileDto {
  name?: string;
  credentials?: Record<string, any>;
  metadata?: Record<string, any>;
  isActive?: boolean;
}

export interface CreateCampaignDto {
  name: string;
  description?: string;
  content: Content;
  platforms: Array<{
    platform: Platform;
    profileIds: string[];
    config?: Record<string, any>;
  }>;
  schedule?: CampaignSchedule;
}

export interface CreateSubmissionDto {
  profileId: string;
  content: Content;
  campaignId?: string;
  priority?: number;
  scheduledFor?: Date;
}

// Query Parameters
export interface ProfileListParams {
  platform?: Platform;
  isActive?: boolean;
  search?: string;
  limit?: number;
  offset?: number;
  sort?: 'name' | 'createdAt' | 'lastUsed';
  order?: 'asc' | 'desc';
}

export interface CampaignListParams {
  status?: CampaignStatus;
  platform?: Platform;
  search?: string;
  limit?: number;
  offset?: number;
  sort?: 'name' | 'createdAt' | 'startedAt';
  order?: 'asc' | 'desc';
}

export interface SubmissionListParams {
  status?: SubmissionStatus;
  platform?: Platform;
  campaignId?: string;
  profileId?: string;
  limit?: number;
  offset?: number;
  sort?: 'createdAt' | 'completedAt';
  order?: 'asc' | 'desc';
  dateFrom?: Date;
  dateTo?: Date;
}

// Error Types
export interface ApiError {
  code: string;
  message: string;
  details?: any;
  statusCode: number;
}

// Analytics Types
export interface UsageStats {
  period: string;
  requests: number;
  submissions: number;
  profiles: number;
  campaigns: number;
  breakdown?: {
    daily?: Array<{ date: string; count: number }>;
    byPlatform?: Record<Platform, number>;
  };
}

export interface PlatformStats {
  platform: Platform;
  submissions: number;
  successRate: number;
  avgDuration: number;
  topErrors?: Array<{ error: string; count: number }>;
}

export interface SuccessRateData {
  overall: number;
  byPlatform: Record<Platform, number>;
  trend: Array<{
    date: string;
    rate: number;
    total: number;
    successful: number;
  }>;
}