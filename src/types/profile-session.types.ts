/**
 * Profile session type definitions (no passwords stored)
 */

export interface ProfileInfo {
  id: string;
  name: string;
  email?: string; // Detected from session
  platform: 'google' | 'x' | 'github' | 'facebook' | 'linkedin';
  createdAt: Date;
  lastUsed?: Date;
  lastVerified?: Date;
  usageCount: number;
  status: 'active' | 'expired' | 'needs_login' | 'rate_limited';
  tags?: string[];
  notes?: string;
}

export interface BrowserProfile {
  profileInfo: ProfileInfo;
  browserDataDir: string; // Path to Playwright's user data directory
  sessionMetadata?: SessionMetadata;
  settings?: ProfileSettings;
}

export interface SessionMetadata {
  loggedInAt: Date;
  expiresAt?: Date;
  lastChecked: Date;
  isValid: boolean;
  cookies?: number; // Number of cookies stored
  localStorage?: number; // Number of localStorage items
  domains?: string[]; // Domains with stored data
}

export interface ProfileSettings {
  viewport?: { width: number; height: number };
  timezone?: string;
  locale?: string;
  userAgent?: string;
  proxy?: ProxyConfig;
  extensions?: string[]; // Paths to browser extensions
}

export interface ProxyConfig {
  server: string;
  bypass?: string[];
}

export interface ProfileHealth {
  profileId: string;
  isHealthy: boolean;
  lastCheck: Date;
  issues?: string[];
  sessionValid: boolean;
  cookiesValid: boolean;
  authStatus?: 'authenticated' | 'unauthenticated' | 'unknown';
}