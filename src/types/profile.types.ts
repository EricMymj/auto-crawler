/**
 * Profile management type definitions
 */

export interface ProfileCredentials {
  email: string;
  password: string;
  totpSecret?: string; // For 2FA support
  backupCodes?: string[];
}

export interface ProfileMetadata {
  id: string;
  name: string;
  platform: 'google' | 'x' | 'github';
  createdAt: Date;
  lastUsed?: Date;
  usageCount: number;
  status: 'active' | 'inactive' | 'suspended' | 'rate_limited';
  rateLimitReset?: Date;
  tags?: string[]; // For categorizing profiles
}

export interface ProfileSession {
  cookies: any[];
  localStorage?: Record<string, string>;
  sessionStorage?: Record<string, string>;
  expiresAt?: Date;
  lastUpdated: Date;
}

export interface Profile {
  metadata: ProfileMetadata;
  credentials: ProfileCredentials;
  session?: ProfileSession;
  settings?: ProfileSettings;
}

export interface ProfileSettings {
  userAgent?: string;
  viewport?: { width: number; height: number };
  timezone?: string;
  locale?: string;
  proxy?: ProxySettings;
  fingerprint?: BrowserFingerprint;
}

export interface ProxySettings {
  server: string;
  username?: string;
  password?: string;
  bypass?: string[];
}

export interface BrowserFingerprint {
  webgl?: boolean;
  canvas?: boolean;
  audio?: boolean;
  fonts?: string[];
  plugins?: string[];
  hardwareConcurrency?: number;
  deviceMemory?: number;
}

export interface ProfileRotationStrategy {
  type: 'round-robin' | 'random' | 'weighted' | 'least-used';
  cooldownMinutes?: number;
  maxRequestsPerProfile?: number;
  weights?: Record<string, number>; // For weighted strategy
}

export interface ProfilePoolConfig {
  profiles: Profile[];
  rotationStrategy: ProfileRotationStrategy;
  maxConcurrent: number;
  sessionPersistence: boolean;
  autoRotateOnRateLimit: boolean;
}

export interface ProjectData {
  title: string;
  description: string;
  url: string;
  thumbnailPath?: string;
  category?: string;
  tags?: string[];
  isOpenSource?: boolean;
}