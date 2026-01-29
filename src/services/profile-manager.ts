/**
 * Profile Manager for handling multiple accounts and sessions
 */

import { v4 as uuidv4 } from 'uuid';
import * as path from 'path';
import * as fs from 'fs/promises';
import {
  Profile,
  ProfileMetadata,
  ProfileCredentials,
  ProfileSession,
  ProfileSettings,
  ProfileRotationStrategy,
  ProfilePoolConfig
} from '../types/profile.types';
import { CredentialVault } from './credential-vault';

export class ProfileManager {
  private vault: CredentialVault;
  private profiles: Map<string, Profile> = new Map();
  private activeProfiles: Set<string> = new Set();
  private rotationIndex: number = 0;
  private sessionPath: string;
  private lastRotation: Map<string, Date> = new Map();

  constructor(
    vaultPath?: string,
    sessionPath: string = path.join(process.cwd(), '.profile-sessions')
  ) {
    this.vault = new CredentialVault(vaultPath);
    this.sessionPath = sessionPath;
  }

  /**
   * Initialize profile manager with master password
   */
  async initialize(masterPassword: string): Promise<void> {
    await this.vault.initialize(masterPassword);
    await fs.mkdir(this.sessionPath, { recursive: true });
    await this.loadAllProfiles();
  }

  /**
   * Create a new profile
   */
  async createProfile(
    name: string,
    platform: 'google' | 'x' | 'github',
    credentials: ProfileCredentials,
    settings?: ProfileSettings
  ): Promise<Profile> {
    const profile: Profile = {
      metadata: {
        id: uuidv4(),
        name,
        platform,
        createdAt: new Date(),
        usageCount: 0,
        status: 'active'
      },
      credentials,
      settings
    };

    await this.vault.saveProfile(profile);
    this.profiles.set(profile.metadata.id, profile);

    return profile;
  }

  /**
   * Load all profiles from vault
   */
  private async loadAllProfiles(): Promise<void> {
    const profileIds = await this.vault.listProfiles();

    for (const id of profileIds) {
      const profile = await this.vault.loadProfile(id);
      if (profile) {
        // Load session if exists
        const session = await this.loadSession(id);
        if (session) {
          profile.session = session;
        }
        this.profiles.set(id, profile);
      }
    }
  }

  /**
   * Get profile by ID
   */
  async getProfile(profileId: string): Promise<Profile | null> {
    if (this.profiles.has(profileId)) {
      return this.profiles.get(profileId) || null;
    }

    const profile = await this.vault.loadProfile(profileId);
    if (profile) {
      const session = await this.loadSession(profileId);
      if (session) {
        profile.session = session;
      }
      this.profiles.set(profileId, profile);
    }

    return profile;
  }

  /**
   * Get all profiles
   */
  getAllProfiles(): Profile[] {
    return Array.from(this.profiles.values());
  }

  /**
   * Get profiles by platform
   */
  getProfilesByPlatform(platform: 'google' | 'x' | 'github'): Profile[] {
    return Array.from(this.profiles.values())
      .filter(p => p.metadata.platform === platform);
  }

  /**
   * Get active profiles
   */
  getActiveProfiles(): Profile[] {
    return Array.from(this.profiles.values())
      .filter(p => p.metadata.status === 'active');
  }

  /**
   * Update profile metadata
   */
  async updateProfile(profileId: string, updates: Partial<ProfileMetadata>): Promise<void> {
    const profile = await this.getProfile(profileId);
    if (!profile) {
      throw new Error(`Profile ${profileId} not found`);
    }

    profile.metadata = { ...profile.metadata, ...updates };
    await this.vault.saveProfile(profile);
  }

  /**
   * Save session for a profile
   */
  async saveSession(profileId: string, session: ProfileSession): Promise<void> {
    const sessionFile = path.join(this.sessionPath, `${profileId}.session.json`);
    await fs.writeFile(sessionFile, JSON.stringify(session, null, 2));

    const profile = await this.getProfile(profileId);
    if (profile) {
      profile.session = session;
    }
  }

  /**
   * Load session for a profile
   */
  async loadSession(profileId: string): Promise<ProfileSession | null> {
    try {
      const sessionFile = path.join(this.sessionPath, `${profileId}.session.json`);
      const data = await fs.readFile(sessionFile, 'utf-8');
      return JSON.parse(data);
    } catch {
      return null;
    }
  }

  /**
   * Clear session for a profile
   */
  async clearSession(profileId: string): Promise<void> {
    try {
      const sessionFile = path.join(this.sessionPath, `${profileId}.session.json`);
      await fs.unlink(sessionFile);

      const profile = await this.getProfile(profileId);
      if (profile) {
        profile.session = undefined;
      }
    } catch {
      // Session file might not exist
    }
  }

  /**
   * Get next profile based on rotation strategy
   */
  async getNextProfile(
    strategy: ProfileRotationStrategy,
    platform?: 'google' | 'x' | 'github'
  ): Promise<Profile | null> {
    let availableProfiles = this.getActiveProfiles();

    if (platform) {
      availableProfiles = availableProfiles.filter(p => p.metadata.platform === platform);
    }

    // Filter out profiles in cooldown
    if (strategy.cooldownMinutes) {
      const now = new Date();
      availableProfiles = availableProfiles.filter(p => {
        const lastUsed = this.lastRotation.get(p.metadata.id);
        if (!lastUsed) return true;

        const cooldownMs = strategy.cooldownMinutes! * 60 * 1000;
        return now.getTime() - lastUsed.getTime() > cooldownMs;
      });
    }

    // Filter out rate-limited profiles
    availableProfiles = availableProfiles.filter(p => {
      if (p.metadata.status === 'rate_limited' && p.metadata.rateLimitReset) {
        return new Date() > p.metadata.rateLimitReset;
      }
      return p.metadata.status === 'active';
    });

    if (availableProfiles.length === 0) {
      return null;
    }

    let selectedProfile: Profile | null = null;

    switch (strategy.type) {
      case 'round-robin':
        selectedProfile = availableProfiles[this.rotationIndex % availableProfiles.length];
        this.rotationIndex++;
        break;

      case 'random':
        selectedProfile = availableProfiles[Math.floor(Math.random() * availableProfiles.length)];
        break;

      case 'least-used':
        selectedProfile = availableProfiles.sort((a, b) =>
          a.metadata.usageCount - b.metadata.usageCount
        )[0];
        break;

      case 'weighted':
        if (strategy.weights) {
          const weightedProfiles = availableProfiles.map(p => ({
            profile: p,
            weight: strategy.weights![p.metadata.id] || 1
          }));

          const totalWeight = weightedProfiles.reduce((sum, wp) => sum + wp.weight, 0);
          let random = Math.random() * totalWeight;

          for (const wp of weightedProfiles) {
            random -= wp.weight;
            if (random <= 0) {
              selectedProfile = wp.profile;
              break;
            }
          }
        } else {
          selectedProfile = availableProfiles[0];
        }
        break;
    }

    if (selectedProfile) {
      // Update usage tracking
      this.lastRotation.set(selectedProfile.metadata.id, new Date());
      selectedProfile.metadata.usageCount++;
      selectedProfile.metadata.lastUsed = new Date();
      await this.vault.saveProfile(selectedProfile);
    }

    return selectedProfile;
  }

  /**
   * Mark profile as active/inactive
   */
  async setProfileStatus(
    profileId: string,
    status: 'active' | 'inactive' | 'suspended' | 'rate_limited',
    rateLimitReset?: Date
  ): Promise<void> {
    const profile = await this.getProfile(profileId);
    if (!profile) {
      throw new Error(`Profile ${profileId} not found`);
    }

    profile.metadata.status = status;
    if (rateLimitReset) {
      profile.metadata.rateLimitReset = rateLimitReset;
    }

    await this.vault.saveProfile(profile);
  }

  /**
   * Check if profile is currently in use
   */
  isProfileActive(profileId: string): boolean {
    return this.activeProfiles.has(profileId);
  }

  /**
   * Mark profile as in use
   */
  markProfileAsActive(profileId: string): void {
    this.activeProfiles.add(profileId);
  }

  /**
   * Mark profile as not in use
   */
  markProfileAsInactive(profileId: string): void {
    this.activeProfiles.delete(profileId);
  }

  /**
   * Delete a profile
   */
  async deleteProfile(profileId: string): Promise<void> {
    await this.vault.deleteProfile(profileId);
    await this.clearSession(profileId);
    this.profiles.delete(profileId);
    this.activeProfiles.delete(profileId);
    this.lastRotation.delete(profileId);
  }

  /**
   * Export profiles (without credentials)
   */
  async exportProfiles(exportPath: string): Promise<void> {
    const profiles = Array.from(this.profiles.values()).map(p => ({
      metadata: p.metadata,
      settings: p.settings
    }));

    await fs.writeFile(exportPath, JSON.stringify(profiles, null, 2));
  }

  /**
   * Get profile statistics
   */
  getStatistics(): {
    total: number;
    byPlatform: Record<string, number>;
    byStatus: Record<string, number>;
    active: number;
    withSessions: number;
  } {
    const profiles = Array.from(this.profiles.values());

    const byPlatform: Record<string, number> = {};
    const byStatus: Record<string, number> = {};

    for (const profile of profiles) {
      // Count by platform
      byPlatform[profile.metadata.platform] = (byPlatform[profile.metadata.platform] || 0) + 1;

      // Count by status
      byStatus[profile.metadata.status] = (byStatus[profile.metadata.status] || 0) + 1;
    }

    return {
      total: profiles.length,
      byPlatform,
      byStatus,
      active: this.activeProfiles.size,
      withSessions: profiles.filter(p => p.session).length
    };
  }

  /**
   * Clean up expired sessions
   */
  async cleanupExpiredSessions(): Promise<number> {
    let cleaned = 0;
    const now = new Date();

    for (const profile of this.profiles.values()) {
      if (profile.session?.expiresAt && new Date(profile.session.expiresAt) < now) {
        await this.clearSession(profile.metadata.id);
        cleaned++;
      }
    }

    return cleaned;
  }

  /**
   * Validate all profiles (check if credentials are still valid)
   */
  async validateProfiles(
    validator: (profile: Profile) => Promise<boolean>
  ): Promise<Map<string, boolean>> {
    const results = new Map<string, boolean>();

    for (const profile of this.profiles.values()) {
      try {
        const isValid = await validator(profile);
        results.set(profile.metadata.id, isValid);

        if (!isValid) {
          await this.setProfileStatus(profile.metadata.id, 'inactive');
        }
      } catch (error) {
        results.set(profile.metadata.id, false);
        console.error(`Validation failed for profile ${profile.metadata.id}:`, error);
      }
    }

    return results;
  }
}