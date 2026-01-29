/**
 * Platform Plugin System Types
 * Core types and interfaces for multi-platform submission system
 */

export type PlatformType = 'product-launch' | 'social-media' | 'community' | 'custom';

export interface PlatformCapabilities {
  supportsScheduling: boolean;
  supportsMedia: boolean;
  supportsThreads: boolean;
  requiresApproval: boolean;
  maxContentLength?: number;
  supportedMediaTypes?: string[];
  rateLimits?: RateLimits;
}

export interface RateLimits {
  postsPerHour?: number;
  postsPerDay?: number;
  customLimits?: Record<string, number>;
}

export interface ContentField {
  name: string;
  type: 'text' | 'textarea' | 'url' | 'image' | 'video' | 'select' | 'tags';
  label: string;
  required: boolean;
  maxLength?: number;
  options?: string[];
  validation?: (value: any) => boolean;
}

export interface MediaAsset {
  type: 'image' | 'video';
  url?: string;
  path?: string;
  mimeType: string;
  size?: number;
  dimensions?: {
    width: number;
    height: number;
  };
}

export interface Content {
  // Core fields (used by all platforms)
  title: string;
  description: string;
  url?: string;

  // Media
  images?: MediaAsset[];
  videos?: MediaAsset[];

  // Platform-specific overrides
  platformOverrides?: {
    [platformId: string]: {
      title?: string;
      description?: string;
      customFields?: Record<string, any>;
    };
  };

  // Metadata
  tags?: string[];
  category?: string;
  language?: string;
}

export interface TransformedContent extends Content {
  platformId: string;
  transformedAt: Date;
  transformations: string[];
}

export interface ValidationResult {
  valid: boolean;
  errors?: ValidationError[];
  warnings?: ValidationWarning[];
}

export interface ValidationError {
  field: string;
  message: string;
  code: string;
}

export interface ValidationWarning {
  field: string;
  message: string;
  suggestion?: string;
}

export interface SubmissionResult {
  success: boolean;
  platformId: string;
  submissionId?: string;
  url?: string;
  response?: any;
  error?: string;
  timestamp: Date;
  metrics?: {
    views?: number;
    likes?: number;
    comments?: number;
    shares?: number;
  };
}

export interface Profile {
  id: string;
  name: string;
  platform: string;
  sessionData?: any;
  status: 'active' | 'needs-login' | 'expired' | 'disabled';
  lastUsed?: Date;
  usageCount: number;
  rateLimitReset?: Date;
}

export interface PlatformAdapter {
  // Platform metadata
  platformId: string;
  platformName: string;
  platformType: PlatformType;

  // Capabilities
  capabilities: PlatformCapabilities;

  // Authentication
  authenticate(profile: Profile): Promise<boolean>;
  validateSession(profile: Profile): Promise<boolean>;

  // Submission
  submit(content: Content, profile: Profile): Promise<SubmissionResult>;

  // Platform-specific
  getRequiredFields(): ContentField[];
  validateContent(content: Content): ValidationResult;
  transformContent(content: Content): Promise<TransformedContent>;

  // Optional methods
  scheduleSubmission?(content: Content, profile: Profile, scheduledTime: Date): Promise<string>;
  cancelScheduled?(scheduledId: string): Promise<boolean>;
  getMetrics?(submissionId: string): Promise<any>;
}