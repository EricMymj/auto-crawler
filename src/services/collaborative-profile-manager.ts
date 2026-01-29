/**
 * Collaborative Profile Manager
 * Extends SessionProfileManager with cloud sync and collaboration features
 */

import { SessionProfileManager } from './session-profile-manager';
import { CloudSyncService } from './cloud-sync-service';
import { BrowserProfile } from '../types/profile-session.types';
import { createSupabaseClient, Database } from '../config/supabase.config';
import * as crypto from 'crypto';
import { SupabaseClient } from '@supabase/supabase-js';
import { v4 as uuidv4 } from 'uuid';

export interface CollaborationConfig {
  enableCloudSync: boolean;
  encryptionKey?: string;
  autoSync?: boolean;
  syncInterval?: number;
  organizationId?: string;
}

export interface Organization {
  id: string;
  name: string;
  owner_id: string;
  members: string[];
  settings: any;
}

export class CollaborativeProfileManager extends SessionProfileManager {
  private cloudSync: CloudSyncService;
  private supabase: SupabaseClient<Database>;
  private config: CollaborationConfig;
  private organization: Organization | null = null;

  constructor(config: CollaborationConfig = { enableCloudSync: true }) {
    super();
    this.config = config;
    this.supabase = createSupabaseClient();

    this.cloudSync = new CloudSyncService(this, {
      encryptionKey: config.encryptionKey,
      autoSync: config.autoSync,
      syncInterval: config.syncInterval
    });
  }

  /**
   * Initialize with cloud features
   */
  async initializeWithCloud(email?: string, password?: string): Promise<void> {
    // Initialize local profile manager
    await super.initialize();

    // Initialize cloud sync if enabled
    if (this.config.enableCloudSync) {
      await this.cloudSync.initialize(email, password);

      // Load organization if configured
      if (this.config.organizationId) {
        await this.loadOrganization(this.config.organizationId);
      }

      // Sync profiles from cloud
      await this.syncFromCloud();
    }
  }

  /**
   * Create organization for team collaboration
   */
  async createOrganization(name: string): Promise<Organization> {
    const { data: { user } } = await this.supabase.auth.getUser();
    if (!user) {
      throw new Error('Must be authenticated to create organization');
    }

    const { data, error } = await this.supabase
      .from('organizations')
      .insert({
        id: crypto.randomUUID ? crypto.randomUUID() : uuidv4(),
        name,
        owner_id: user.id,
        members: [],
        settings: {}
      })
      .select()
      .single();

    if (error || !data) {
      throw new Error(`Failed to create organization: ${error?.message}`);
    }

    this.organization = data as Organization;
    console.log(`✅ Organization "${name}" created`);

    return this.organization;
  }

  /**
   * Load organization
   */
  async loadOrganization(organizationId: string): Promise<void> {
    const { data, error } = await this.supabase
      .from('organizations')
      .select('*')
      .eq('id', organizationId)
      .single();

    if (error || !data) {
      throw new Error(`Failed to load organization: ${error?.message}`);
    }

    this.organization = data as Organization;
    console.log(`✅ Loaded organization: ${this.organization.name}`);
  }

  /**
   * Add member to organization
   */
  async addOrganizationMember(userEmail: string): Promise<void> {
    if (!this.organization) {
      throw new Error('No organization loaded');
    }

    // Get user ID from email
    // For now, we'll use a simple approach - in production, implement proper user lookup
    const { data: userData, error: userError } = await this.supabase
      .from('auth.users' as any)
      .select('id')
      .eq('email', userEmail)
      .single();

    if (userError || !userData) {
      throw new Error(`User ${userEmail} not found`);
    }

    const userId = (userData as any).id;
    const members = [...this.organization.members, userId];

    const { error } = await this.supabase
      .from('organizations')
      .update({ members } as any)
      .eq('id', this.organization.id);

    if (error) {
      throw new Error(`Failed to add member: ${error.message}`);
    }

    this.organization.members = members;
    console.log(`✅ Added ${userEmail} to organization`);
  }

  /**
   * Share profile with organization
   */
  async shareProfileWithOrganization(profileId: string): Promise<void> {
    if (!this.organization) {
      throw new Error('No organization loaded');
    }

    const profile = this.getProfile(profileId);
    if (!profile) {
      throw new Error(`Profile ${profileId} not found`);
    }

    // Upload profile to cloud with organization
    await this.cloudSync.uploadProfile(profileId);

    // Update profile with organization ID
    const { error } = await this.supabase
      .from('profiles')
      .update({ organization_id: this.organization.id } as any)
      .eq('id', profileId);

    if (error) {
      throw new Error(`Failed to share profile: ${error.message}`);
    }

    console.log(`✅ Profile "${profile.profileInfo.name}" shared with organization`);
  }

  /**
   * Get shared profiles
   */
  async getSharedProfiles(): Promise<BrowserProfile[]> {
    const { data: { user } } = await this.supabase.auth.getUser();
    if (!user) {
      return [];
    }

    const { data: profiles, error } = await this.supabase
      .rpc('get_shared_profiles', { user_id: user.id });

    if (error || !profiles) {
      console.error('Failed to get shared profiles:', error);
      return [];
    }

    const browserProfiles: BrowserProfile[] = [];

    for (const profileData of profiles) {
      const profile = await this.cloudSync.downloadProfile(profileData.id);
      if (profile) {
        browserProfiles.push(profile);
      }
    }

    return browserProfiles;
  }

  /**
   * Sync profiles from cloud
   */
  async syncFromCloud(): Promise<void> {
    console.log('🔄 Syncing profiles from cloud...');

    try {
      const cloudProfiles = await this.cloudSync.listCloudProfiles();

      for (const cloudProfile of cloudProfiles) {
        const localProfile = this.getProfile(cloudProfile.id);

        if (!localProfile ||
            new Date(cloudProfile.updated_at) > new Date(localProfile.profileInfo.lastUsed || 0)) {
          // Download newer or missing profile
          const profile = await this.cloudSync.downloadProfile(cloudProfile.id);
          if (profile) {
            // Add to local profiles
            this.profiles.set(profile.profileInfo.id, profile);
            console.log(`  📥 Downloaded: ${profile.profileInfo.name}`);
          }
        }
      }

      await this.saveProfiles();
      console.log('✅ Cloud sync completed');
    } catch (error) {
      console.error('Cloud sync failed:', error);
    }
  }

  /**
   * Sync profile to cloud
   */
  async syncProfileToCloud(profileId: string): Promise<void> {
    await this.cloudSync.uploadProfile(profileId);
  }

  /**
   * Get real-time profile updates
   */
  subscribeToProfileUpdates(callback: (profile: any) => void): () => void {
    const subscription = this.supabase
      .channel('profile-updates')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'profiles'
        },
        (payload) => {
          console.log('Profile update received:', payload);
          callback(payload);
        }
      )
      .subscribe();

    // Return unsubscribe function
    return () => {
      subscription.unsubscribe();
    };
  }

  /**
   * Get usage statistics for all profiles
   */
  async getUsageStatistics(): Promise<any> {
    const { data, error } = await this.supabase
      .from('profile_stats')
      .select('*')
      .order('total_uses', { ascending: false });

    if (error) {
      console.error('Failed to get usage statistics:', error);
      return [];
    }

    return data;
  }

  /**
   * Log profile usage
   */
  async logUsage(
    profileId: string,
    action: string,
    projectData?: any,
    success: boolean = true,
    errorMessage?: string,
    durationMs?: number
  ): Promise<void> {
    await this.cloudSync.logUsage(
      profileId,
      action,
      projectData,
      success,
      errorMessage,
      durationMs
    );
  }

  /**
   * Get organization members
   */
  async getOrganizationMembers(): Promise<any[]> {
    if (!this.organization) {
      return [];
    }

    const { data, error } = await this.supabase
      .from('auth.users')
      .select('id, email, created_at')
      .in('id', [...this.organization.members, this.organization.owner_id]);

    if (error) {
      console.error('Failed to get organization members:', error);
      return [];
    }

    return data || [];
  }

  /**
   * Remove member from organization
   */
  async removeOrganizationMember(userId: string): Promise<void> {
    if (!this.organization) {
      throw new Error('No organization loaded');
    }

    const members = this.organization.members.filter(id => id !== userId);

    const { error } = await this.supabase
      .from('organizations')
      .update({ members } as any)
      .eq('id', this.organization.id);

    if (error) {
      throw new Error(`Failed to remove member: ${error.message}`);
    }

    this.organization.members = members;
    console.log('✅ Member removed from organization');
  }

  /**
   * Get activity logs
   */
  async getActivityLogs(profileId?: string, limit: number = 100): Promise<any[]> {
    let query = this.supabase
      .from('usage_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(limit);

    if (profileId) {
      query = query.eq('profile_id', profileId);
    }

    const { data, error } = await query;

    if (error) {
      console.error('Failed to get activity logs:', error);
      return [];
    }

    return data || [];
  }

  /**
   * Clean up cloud resources
   */
  async cleanup(): Promise<void> {
    // Stop auto sync
    this.cloudSync.stopAutoSync();

    // Clean expired contexts
    const cleaned = await this.cloudSync.cleanupExpiredContexts();
    console.log(`🧹 Cleaned ${cleaned} expired contexts`);

    // Close local contexts
    await this.closeAll();
  }
}