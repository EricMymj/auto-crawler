/**
 * Cloud Sync Service for Supabase integration
 * Handles syncing profiles and browser contexts to/from Supabase
 */

import { SupabaseClient } from '@supabase/supabase-js';
import * as fs from 'fs/promises';
import * as path from 'path';
import * as crypto from 'crypto';
import * as zlib from 'zlib';
import { promisify } from 'util';
import { createSupabaseClient, Database, isSupabaseConfigured } from '../config/supabase.config';
import { BrowserProfile, ProfileInfo } from '../types/profile-session.types';
import { SessionProfileManager } from './session-profile-manager';

const gzip = promisify(zlib.gzip);
const gunzip = promisify(zlib.gunzip);

export interface CloudSyncConfig {
  encryptionKey?: string;
  compressionEnabled?: boolean;
  autoSync?: boolean;
  syncInterval?: number; // in minutes
}

export class CloudSyncService {
  private supabase: SupabaseClient<Database>;
  private profileManager: SessionProfileManager;
  private config: CloudSyncConfig;
  private encryptionKey: Buffer | null = null;
  private syncTimer: NodeJS.Timer | null = null;
  private userId: string | null = null;

  constructor(profileManager: SessionProfileManager, config: CloudSyncConfig = {}) {
    this.profileManager = profileManager;
    this.config = {
      compressionEnabled: true,
      autoSync: false,
      syncInterval: 30,
      ...config
    };

    this.supabase = createSupabaseClient();

    if (this.config.encryptionKey) {
      this.encryptionKey = crypto.scryptSync(this.config.encryptionKey, 'salt', 32);
    }
  }

  /**
   * Initialize cloud sync
   */
  async initialize(email?: string, password?: string): Promise<void> {
    if (!isSupabaseConfigured()) {
      console.log('⚠️  Supabase not configured. Cloud sync disabled.');
      return;
    }

    // Authenticate if credentials provided
    if (email && password) {
      await this.authenticate(email, password);
    }

    // Get current user
    const { data: { user } } = await this.supabase.auth.getUser();
    if (user) {
      this.userId = user.id;
      console.log(`☁️  Cloud sync initialized for user: ${user.email}`);

      if (this.config.autoSync) {
        this.startAutoSync();
      }
    } else {
      console.log('⚠️  Not authenticated. Cloud sync features limited.');
    }
  }

  /**
   * Authenticate with Supabase
   */
  async authenticate(email: string, password: string): Promise<void> {
    const { data, error } = await this.supabase.auth.signInWithPassword({
      email,
      password
    });

    if (error) {
      throw new Error(`Authentication failed: ${error.message}`);
    }

    this.userId = data.user.id;
    console.log(`✅ Authenticated as: ${data.user.email}`);
  }

  /**
   * Upload profile to cloud
   */
  async uploadProfile(profileId: string): Promise<void> {
    const profile = this.profileManager.getProfile(profileId);
    if (!profile) {
      throw new Error(`Profile ${profileId} not found`);
    }

    if (!this.userId) {
      throw new Error('Not authenticated');
    }

    console.log(`⬆️  Uploading profile: ${profile.profileInfo.name}`);

    // Prepare profile data for database
    const profileData = {
      id: profile.profileInfo.id,
      user_id: this.userId,
      name: profile.profileInfo.name,
      platform: profile.profileInfo.platform,
      email: profile.profileInfo.email,
      status: profile.profileInfo.status,
      session_metadata: profile.sessionMetadata,
      settings: profile.settings,
      usage_count: profile.profileInfo.usageCount,
      last_used: profile.profileInfo.lastUsed?.toISOString(),
      last_verified: profile.profileInfo.lastVerified?.toISOString()
    };

    // Upload profile metadata
    const { error: profileError } = await this.supabase
      .from('profiles')
      .upsert(profileData, {
        onConflict: 'id'
      });

    if (profileError) {
      throw new Error(`Failed to upload profile: ${profileError.message}`);
    }

    // Upload browser context if exists
    await this.uploadBrowserContext(profileId);

    console.log(`✅ Profile uploaded successfully`);
  }

  /**
   * Upload browser context (cookies, storage)
   */
  private async uploadBrowserContext(profileId: string): Promise<void> {
    const profile = this.profileManager.getProfile(profileId);
    if (!profile) return;

    try {
      // Read browser data directory
      const browserDataPath = profile.browserDataDir;
      const cookiesPath = path.join(browserDataPath, 'Default', 'Cookies');
      const localStoragePath = path.join(browserDataPath, 'Default', 'Local Storage');

      let contextData: any = {};

      // Try to read cookies file
      try {
        const cookiesData = await fs.readFile(cookiesPath);
        contextData.cookies = cookiesData.toString('base64');
      } catch {
        // Cookies file might not exist
      }

      // Compress and encrypt if configured
      let processedData: string;
      let compressionType: 'gzip' | null = null;

      if (this.config.compressionEnabled) {
        const compressed = await gzip(JSON.stringify(contextData));
        processedData = compressed.toString('base64');
        compressionType = 'gzip';
      } else {
        processedData = JSON.stringify(contextData);
      }

      if (this.encryptionKey) {
        processedData = this.encrypt(processedData);
      }

      // Upload to database
      const { error } = await this.supabase
        .from('browser_contexts')
        .upsert({
          profile_id: profileId,
          encrypted_data: processedData,
          compression_type: compressionType,
          size_bytes: processedData.length,
          expires_at: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString() // 30 days
        }, {
          onConflict: 'profile_id'
        });

      if (error) {
        console.error('Failed to upload browser context:', error);
      }
    } catch (error) {
      console.error('Error uploading browser context:', error);
    }
  }

  /**
   * Download profile from cloud
   */
  async downloadProfile(profileId: string): Promise<BrowserProfile | null> {
    console.log(`⬇️  Downloading profile: ${profileId}`);

    // Fetch profile from database
    const { data: profileData, error } = await this.supabase
      .from('profiles')
      .select('*')
      .eq('id', profileId)
      .single();

    if (error || !profileData) {
      console.error('Failed to download profile:', error);
      return null;
    }

    // Convert to local profile format
    const profile: BrowserProfile = {
      profileInfo: {
        id: profileData.id,
        name: profileData.name,
        email: profileData.email,
        platform: profileData.platform,
        createdAt: new Date(profileData.created_at),
        lastUsed: profileData.last_used ? new Date(profileData.last_used) : undefined,
        lastVerified: profileData.last_verified ? new Date(profileData.last_verified) : undefined,
        usageCount: profileData.usage_count,
        status: profileData.status
      },
      browserDataDir: path.join(process.cwd(), 'browser-profiles', profileData.id),
      sessionMetadata: profileData.session_metadata,
      settings: profileData.settings
    };

    // Download and restore browser context
    await this.downloadBrowserContext(profileId, profile.browserDataDir);

    console.log(`✅ Profile downloaded successfully`);

    return profile;
  }

  /**
   * Download browser context
   */
  private async downloadBrowserContext(profileId: string, browserDataDir: string): Promise<void> {
    const { data: contextData, error } = await this.supabase
      .from('browser_contexts')
      .select('*')
      .eq('profile_id', profileId)
      .single();

    if (error || !contextData || !contextData.encrypted_data) {
      return;
    }

    try {
      let processedData = contextData.encrypted_data;

      // Decrypt if encrypted
      if (this.encryptionKey) {
        processedData = this.decrypt(processedData);
      }

      // Decompress if compressed
      let contextJson: any;
      if (contextData.compression_type === 'gzip') {
        const decompressed = await gunzip(Buffer.from(processedData, 'base64'));
        contextJson = JSON.parse(decompressed.toString());
      } else {
        contextJson = JSON.parse(processedData);
      }

      // Restore cookies
      if (contextJson.cookies) {
        const cookiesPath = path.join(browserDataDir, 'Default', 'Cookies');
        await fs.mkdir(path.dirname(cookiesPath), { recursive: true });
        await fs.writeFile(cookiesPath, Buffer.from(contextJson.cookies, 'base64'));
      }

      console.log('✅ Browser context restored');
    } catch (error) {
      console.error('Error downloading browser context:', error);
    }
  }

  /**
   * Sync all profiles
   */
  async syncAllProfiles(): Promise<void> {
    if (!this.userId) {
      console.log('⚠️  Not authenticated. Cannot sync profiles.');
      return;
    }

    console.log('🔄 Syncing all profiles...');

    // Upload local profiles
    const localProfiles = this.profileManager.getAllProfiles();
    for (const profile of localProfiles) {
      try {
        await this.uploadProfile(profile.profileInfo.id);
      } catch (error) {
        console.error(`Failed to sync profile ${profile.profileInfo.name}:`, error);
      }
    }

    // Download remote profiles not in local
    const { data: remoteProfiles } = await this.supabase
      .from('profiles')
      .select('id, name')
      .eq('user_id', this.userId);

    if (remoteProfiles) {
      for (const remoteProfile of remoteProfiles) {
        const localProfile = this.profileManager.getProfile(remoteProfile.id);
        if (!localProfile) {
          console.log(`📥 Found new remote profile: ${remoteProfile.name}`);
          await this.downloadProfile(remoteProfile.id);
        }
      }
    }

    console.log('✅ Sync completed');
  }

  /**
   * List cloud profiles
   */
  async listCloudProfiles(): Promise<any[]> {
    const { data, error } = await this.supabase
      .from('profiles')
      .select('*')
      .order('name');

    if (error) {
      console.error('Failed to list cloud profiles:', error);
      return [];
    }

    return data || [];
  }

  /**
   * Share profile with another user
   */
  async shareProfile(profileId: string, userEmail: string): Promise<void> {
    // Get user ID from email
    const { data: userData } = await this.supabase
      .from('auth.users')
      .select('id')
      .eq('email', userEmail)
      .single();

    if (!userData) {
      throw new Error(`User ${userEmail} not found`);
    }

    // Update profile shared_with array
    const { data: profile } = await this.supabase
      .from('profiles')
      .select('shared_with')
      .eq('id', profileId)
      .single();

    const sharedWith = profile?.shared_with || [];
    if (!sharedWith.includes(userData.id)) {
      sharedWith.push(userData.id);

      const { error } = await this.supabase
        .from('profiles')
        .update({ shared_with: sharedWith })
        .eq('id', profileId);

      if (error) {
        throw new Error(`Failed to share profile: ${error.message}`);
      }
    }

    console.log(`✅ Profile shared with ${userEmail}`);
  }

  /**
   * Log usage
   */
  async logUsage(
    profileId: string,
    action: string,
    projectData?: any,
    success: boolean = true,
    errorMessage?: string,
    durationMs?: number
  ): Promise<void> {
    if (!this.userId) return;

    await this.supabase
      .from('usage_logs')
      .insert({
        profile_id: profileId,
        user_id: this.userId,
        action,
        project_data: projectData,
        success,
        error_message: errorMessage,
        duration_ms: durationMs
      });
  }

  /**
   * Get profile statistics
   */
  async getProfileStats(profileId: string): Promise<any> {
    const { data, error } = await this.supabase
      .from('profile_stats')
      .select('*')
      .eq('profile_id', profileId)
      .single();

    if (error) {
      console.error('Failed to get profile stats:', error);
      return null;
    }

    return data;
  }

  /**
   * Start auto sync
   */
  private startAutoSync(): void {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
    }

    const intervalMs = (this.config.syncInterval || 30) * 60 * 1000;

    this.syncTimer = setInterval(async () => {
      try {
        await this.syncAllProfiles();
      } catch (error) {
        console.error('Auto sync failed:', error);
      }
    }, intervalMs);

    console.log(`⏰ Auto sync enabled (every ${this.config.syncInterval} minutes)`);
  }

  /**
   * Stop auto sync
   */
  stopAutoSync(): void {
    if (this.syncTimer) {
      clearInterval(this.syncTimer);
      this.syncTimer = null;
      console.log('⏹️  Auto sync stopped');
    }
  }

  /**
   * Encrypt data
   */
  private encrypt(data: string): string {
    if (!this.encryptionKey) return data;

    const iv = crypto.randomBytes(16);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.encryptionKey, iv);

    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const authTag = cipher.getAuthTag();

    return JSON.stringify({
      encrypted,
      iv: iv.toString('hex'),
      authTag: authTag.toString('hex')
    });
  }

  /**
   * Decrypt data
   */
  private decrypt(encryptedData: string): string {
    if (!this.encryptionKey) return encryptedData;

    const { encrypted, iv, authTag } = JSON.parse(encryptedData);

    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      this.encryptionKey,
      Buffer.from(iv, 'hex')
    );

    decipher.setAuthTag(Buffer.from(authTag, 'hex'));

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Clean up expired contexts
   */
  async cleanupExpiredContexts(): Promise<number> {
    const { data, error } = await this.supabase
      .rpc('clean_expired_contexts');

    if (error) {
      console.error('Failed to clean expired contexts:', error);
      return 0;
    }

    return data || 0;
  }
}