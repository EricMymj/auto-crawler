/**
 * Session-based Profile Manager (no password storage)
 * Uses Playwright's persistent contexts to maintain logged-in sessions
 */

import { chromium, firefox, webkit, Browser, BrowserContext, Page } from 'playwright';
import * as fs from 'fs/promises';
import * as path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  ProfileInfo,
  BrowserProfile,
  SessionMetadata,
  ProfileSettings,
  ProfileHealth
} from '../types/profile-session.types';

export class SessionProfileManager {
  private profilesDir: string;
  private metadataFile: string;
  protected profiles: Map<string, BrowserProfile> = new Map();
  private activeContexts: Map<string, BrowserContext> = new Map();

  constructor(
    profilesDir: string = path.join(process.cwd(), 'browser-profiles'),
    metadataFile: string = path.join(process.cwd(), 'profiles-metadata.json')
  ) {
    this.profilesDir = profilesDir;
    this.metadataFile = metadataFile;
  }

  /**
   * Initialize the profile manager
   */
  async initialize(): Promise<void> {
    // Create profiles directory
    await fs.mkdir(this.profilesDir, { recursive: true });

    // Load existing profiles
    await this.loadProfiles();

    console.log(`Loaded ${this.profiles.size} profiles`);
  }

  /**
   * Create a new profile with manual login
   */
  async createProfile(
    name: string,
    platform: ProfileInfo['platform'],
    settings?: ProfileSettings
  ): Promise<BrowserProfile> {
    const profileId = uuidv4();
    const browserDataDir = path.join(this.profilesDir, profileId);

    const profileInfo: ProfileInfo = {
      id: profileId,
      name,
      platform,
      createdAt: new Date(),
      usageCount: 0,
      status: 'needs_login'
    };

    const profile: BrowserProfile = {
      profileInfo,
      browserDataDir,
      settings
    };

    // Save profile
    this.profiles.set(profileId, profile);
    await this.saveProfiles();

    console.log(`Created profile "${name}" (${profileId})`);
    console.log(`Profile directory: ${browserDataDir}`);

    return profile;
  }

  /**
   * Setup profile with manual login
   */
  async setupProfileLogin(
    profileId: string,
    browserType: 'chromium' | 'firefox' | 'webkit' = 'chromium'
  ): Promise<boolean> {
    const profile = this.profiles.get(profileId);
    if (!profile) {
      throw new Error(`Profile ${profileId} not found`);
    }

    console.log(`\n🔐 Manual Login Setup for "${profile.profileInfo.name}"`);
    console.log('─'.repeat(50));
    console.log('A browser window will open. Please:');
    console.log('1. Log in to your account');
    console.log('2. Complete any 2FA if required');
    console.log('3. Make sure you\'re fully logged in');
    console.log('4. The browser will close automatically after 2 minutes');
    console.log('5. Or press Enter in the terminal when done');
    console.log('─'.repeat(50));

    const launcher = this.getBrowserLauncher(browserType);

    // Launch browser with persistent context
    const context = await launcher.launchPersistentContext(profile.browserDataDir, {
      headless: false,
      viewport: profile.settings?.viewport || { width: 1280, height: 720 },
      userAgent: profile.settings?.userAgent,
      locale: profile.settings?.locale || 'en-US',
      timezoneId: profile.settings?.timezone || 'America/New_York',
      proxy: profile.settings?.proxy ? {
        server: profile.settings.proxy.server,
        bypass: profile.settings.proxy.bypass?.join(',')
      } : undefined,
      devtools: false
    });

    // Open the appropriate login page
    const page = await context.newPage();
    await this.navigateToLoginPage(page, profile.profileInfo.platform);

    // Wait for user to complete login (with timeout)
    const loginComplete = await this.waitForLogin(page, profile.profileInfo.platform);

    if (loginComplete) {
      // Detect email if possible
      const email = await this.detectEmail(page, profile.profileInfo.platform);
      if (email) {
        profile.profileInfo.email = email;
      }

      // Update session metadata
      profile.sessionMetadata = await this.captureSessionMetadata(context);
      profile.profileInfo.status = 'active';
      profile.profileInfo.lastUsed = new Date();

      await this.saveProfiles();

      console.log(`\n✅ Login successful for "${profile.profileInfo.name}"`);
      if (email) {
        console.log(`   Detected email: ${email}`);
      }
    } else {
      console.log(`\n❌ Login was not completed for "${profile.profileInfo.name}"`);
    }

    await context.close();

    return loginComplete;
  }

  /**
   * Get browser launcher
   */
  private getBrowserLauncher(type: 'chromium' | 'firefox' | 'webkit') {
    switch (type) {
      case 'firefox':
        return firefox;
      case 'webkit':
        return webkit;
      default:
        return chromium;
    }
  }

  /**
   * Navigate to platform login page
   */
  private async navigateToLoginPage(page: Page, platform: ProfileInfo['platform']): Promise<void> {
    const loginUrls = {
      google: 'https://accounts.google.com',
      x: 'https://x.com/login',
      github: 'https://github.com/login',
      facebook: 'https://www.facebook.com/login',
      linkedin: 'https://www.linkedin.com/login'
    };

    await page.goto(loginUrls[platform] || loginUrls.google);
  }

  /**
   * Wait for user to complete login
   */
  private async waitForLogin(
    page: Page,
    platform: ProfileInfo['platform'],
    timeoutMs: number = 120000
  ): Promise<boolean> {
    const successUrls = {
      google: ['myaccount.google.com', 'mail.google.com', 'google.com/search'],
      x: ['x.com/home', 'twitter.com/home'],
      github: ['github.com/dashboard', 'github.com/'],
      facebook: ['facebook.com/home', 'facebook.com/'],
      linkedin: ['linkedin.com/feed', 'linkedin.com/in/']
    };

    const patterns = successUrls[platform] || successUrls.google;

    try {
      // Wait for navigation to success page
      await page.waitForURL(
        (url) => patterns.some(pattern => url.href.includes(pattern)),
        { timeout: timeoutMs }
      );

      // Additional wait to ensure page is fully loaded
      await page.waitForLoadState('networkidle');

      return true;
    } catch (error) {
      // Check if we're already on a success page
      const currentUrl = page.url();
      return patterns.some(pattern => currentUrl.includes(pattern));
    }
  }

  /**
   * Detect logged-in email
   */
  private async detectEmail(page: Page, platform: ProfileInfo['platform']): Promise<string | null> {
    try {
      let email: string | null = null;

      switch (platform) {
        case 'google':
          // Try to get email from Google account
          await page.goto('https://myaccount.google.com');
          email = await page.locator('[data-email]').first().getAttribute('data-email').catch(() => null);
          if (!email) {
            email = await page.locator('.gb_ob').first().textContent().catch(() => null);
          }
          break;

        case 'github':
          // Get GitHub username
          email = await page.locator('meta[name="user-login"]').getAttribute('content').catch(() => null);
          break;

        case 'x':
          // Get X/Twitter handle
          await page.goto('https://x.com/settings/account');
          email = await page.locator('[data-testid="UserName"]').first().textContent().catch(() => null);
          break;
      }

      return email;
    } catch {
      return null;
    }
  }

  /**
   * Capture session metadata
   */
  private async captureSessionMetadata(context: BrowserContext): Promise<SessionMetadata> {
    const cookies = await context.cookies();
    const pages = context.pages();

    const domains = new Set<string>();
    let localStorageCount = 0;

    for (const page of pages) {
      try {
        const url = new URL(page.url());
        domains.add(url.hostname);

        // Count localStorage items
        const count = await page.evaluate(() => {
          try {
            return window.localStorage.length;
          } catch {
            return 0;
          }
        });
        localStorageCount += count;
      } catch {
        // Page might not have a valid URL
      }
    }

    return {
      loggedInAt: new Date(),
      lastChecked: new Date(),
      isValid: true,
      cookies: cookies.length,
      localStorage: localStorageCount,
      domains: Array.from(domains)
    };
  }

  /**
   * Open existing profile context
   */
  async openProfile(
    profileId: string,
    browserType: 'chromium' | 'firefox' | 'webkit' = 'chromium',
    options: { headless?: boolean } = {}
  ): Promise<BrowserContext> {
    const profile = this.profiles.get(profileId);
    if (!profile) {
      throw new Error(`Profile ${profileId} not found`);
    }

    // Check if context already exists
    if (this.activeContexts.has(profileId)) {
      return this.activeContexts.get(profileId)!;
    }

    const launcher = this.getBrowserLauncher(browserType);

    // Launch with existing profile data
    const context = await launcher.launchPersistentContext(profile.browserDataDir, {
      headless: options.headless ?? false,
      viewport: profile.settings?.viewport || { width: 1280, height: 720 },
      userAgent: profile.settings?.userAgent,
      locale: profile.settings?.locale || 'en-US',
      timezoneId: profile.settings?.timezone || 'America/New_York',
      proxy: profile.settings?.proxy ? {
        server: profile.settings.proxy.server,
        bypass: profile.settings.proxy.bypass?.join(','),
      } : undefined
    });

    // Store active context
    this.activeContexts.set(profileId, context);

    // Update usage
    profile.profileInfo.lastUsed = new Date();
    profile.profileInfo.usageCount++;
    await this.saveProfiles();

    return context;
  }

  /**
   * Close profile context
   */
  async closeProfile(profileId: string): Promise<void> {
    const context = this.activeContexts.get(profileId);
    if (context) {
      await context.close();
      this.activeContexts.delete(profileId);
    }
  }

  /**
   * Check profile health
   */
  async checkProfileHealth(profileId: string): Promise<ProfileHealth> {
    const profile = this.profiles.get(profileId);
    if (!profile) {
      throw new Error(`Profile ${profileId} not found`);
    }

    const health: ProfileHealth = {
      profileId,
      isHealthy: true,
      lastCheck: new Date(),
      issues: [],
      sessionValid: false,
      cookiesValid: false
    };

    try {
      // Open context to check
      const context = await this.openProfile(profileId, 'chromium', { headless: true });
      const page = await context.newPage();

      // Check platform-specific auth
      const isAuthenticated = await this.checkAuthentication(page, profile.profileInfo.platform);
      health.authStatus = isAuthenticated ? 'authenticated' : 'unauthenticated';
      health.sessionValid = isAuthenticated;

      // Check cookies
      const cookies = await context.cookies();
      health.cookiesValid = cookies.length > 0;

      if (!isAuthenticated) {
        health.isHealthy = false;
        health.issues?.push('Not authenticated - needs re-login');
        profile.profileInfo.status = 'needs_login';
      } else {
        profile.profileInfo.status = 'active';
        profile.profileInfo.lastVerified = new Date();
      }

      await page.close();
      await this.closeProfile(profileId);

      await this.saveProfiles();
    } catch (error) {
      health.isHealthy = false;
      health.issues?.push(`Health check failed: ${error}`);
    }

    return health;
  }

  /**
   * Check if authenticated
   */
  private async checkAuthentication(page: Page, platform: ProfileInfo['platform']): Promise<boolean> {
    try {
      switch (platform) {
        case 'google':
          await page.goto('https://myaccount.google.com', { waitUntil: 'networkidle' });
          return !page.url().includes('accounts.google.com/signin');

        case 'github':
          await page.goto('https://github.com', { waitUntil: 'networkidle' });
          const avatar = await page.$('.Header-link--profile');
          return !!avatar;

        case 'x':
          await page.goto('https://x.com/home', { waitUntil: 'networkidle' });
          return !page.url().includes('/login');

        default:
          return false;
      }
    } catch {
      return false;
    }
  }

  /**
   * Get all profiles
   */
  getAllProfiles(): BrowserProfile[] {
    return Array.from(this.profiles.values());
  }

  /**
   * Get profile by ID
   */
  getProfile(profileId: string): BrowserProfile | null {
    return this.profiles.get(profileId) || null;
  }

  /**
   * Get profiles by platform
   */
  getProfilesByPlatform(platform: ProfileInfo['platform']): BrowserProfile[] {
    return Array.from(this.profiles.values())
      .filter(p => p.profileInfo.platform === platform);
  }

  /**
   * Get active profiles
   */
  getActiveProfiles(): BrowserProfile[] {
    return Array.from(this.profiles.values())
      .filter(p => p.profileInfo.status === 'active');
  }

  /**
   * Delete profile
   */
  async deleteProfile(profileId: string): Promise<void> {
    // Close context if active
    await this.closeProfile(profileId);

    // Delete browser data directory
    const profile = this.profiles.get(profileId);
    if (profile) {
      try {
        await fs.rm(profile.browserDataDir, { recursive: true, force: true });
      } catch {
        // Directory might not exist
      }
    }

    // Remove from profiles
    this.profiles.delete(profileId);
    await this.saveProfiles();
  }

  /**
   * Update profile info
   */
  async updateProfile(profileId: string, updates: Partial<ProfileInfo>): Promise<void> {
    const profile = this.profiles.get(profileId);
    if (!profile) {
      throw new Error(`Profile ${profileId} not found`);
    }

    profile.profileInfo = { ...profile.profileInfo, ...updates };
    await this.saveProfiles();
  }

  /**
   * Load profiles from disk
   */
  private async loadProfiles(): Promise<void> {
    try {
      const data = await fs.readFile(this.metadataFile, 'utf-8');
      const profiles = JSON.parse(data);

      for (const profile of profiles) {
        // Convert dates
        profile.profileInfo.createdAt = new Date(profile.profileInfo.createdAt);
        if (profile.profileInfo.lastUsed) {
          profile.profileInfo.lastUsed = new Date(profile.profileInfo.lastUsed);
        }
        if (profile.profileInfo.lastVerified) {
          profile.profileInfo.lastVerified = new Date(profile.profileInfo.lastVerified);
        }

        this.profiles.set(profile.profileInfo.id, profile);
      }
    } catch {
      // File doesn't exist yet
    }
  }

  /**
   * Save profiles to disk
   */
  protected async saveProfiles(): Promise<void> {
    const profiles = Array.from(this.profiles.values());
    await fs.writeFile(this.metadataFile, JSON.stringify(profiles, null, 2));
  }

  /**
   * Rotate profiles using specified strategy
   */
  async rotateProfile(profileIds: string[]): Promise<BrowserProfile | null> {
    if (profileIds.length === 0) return null;

    const rotationType = process.env.ROTATION_TYPE || 'round-robin';
    let selectedProfile: BrowserProfile | null = null;

    switch (rotationType) {
      case 'random':
        const randomIndex = Math.floor(Math.random() * profileIds.length);
        selectedProfile = this.profiles.get(profileIds[randomIndex]) || null;
        break;

      case 'least-used':
        let leastUsed: BrowserProfile | null = null;
        let minUsage = Infinity;

        for (const id of profileIds) {
          const profile = this.profiles.get(id);
          if (profile && profile.profileInfo.usageCount < minUsage) {
            minUsage = profile.profileInfo.usageCount;
            leastUsed = profile;
          }
        }
        selectedProfile = leastUsed;
        break;

      case 'round-robin':
      default:
        // Simple round-robin: pick the one with oldest lastUsed
        let oldestTime = new Date().getTime();
        for (const id of profileIds) {
          const profile = this.profiles.get(id);
          if (profile) {
            const lastUsed = profile.profileInfo.lastUsed
              ? new Date(profile.profileInfo.lastUsed).getTime()
              : 0;
            if (lastUsed < oldestTime) {
              oldestTime = lastUsed;
              selectedProfile = profile;
            }
          }
        }
        break;
    }

    if (selectedProfile) {
      // Update usage stats
      selectedProfile.profileInfo.usageCount++;
      selectedProfile.profileInfo.lastUsed = new Date();
      await this.saveProfiles();
    }

    return selectedProfile;
  }

  /**
   * Close all contexts
   */
  async closeAll(): Promise<void> {
    for (const [profileId, context] of this.activeContexts) {
      await context.close();
    }
    this.activeContexts.clear();
  }

  /**
   * Get statistics
   */
  getStatistics(): {
    total: number;
    byPlatform: Record<string, number>;
    byStatus: Record<string, number>;
    active: number;
    needsLogin: number;
  } {
    const profiles = Array.from(this.profiles.values());

    const byPlatform: Record<string, number> = {};
    const byStatus: Record<string, number> = {};

    for (const profile of profiles) {
      // Count by platform
      byPlatform[profile.profileInfo.platform] =
        (byPlatform[profile.profileInfo.platform] || 0) + 1;

      // Count by status
      byStatus[profile.profileInfo.status] =
        (byStatus[profile.profileInfo.status] || 0) + 1;
    }

    return {
      total: profiles.length,
      byPlatform,
      byStatus,
      active: byStatus.active || 0,
      needsLogin: byStatus.needs_login || 0
    };
  }
}