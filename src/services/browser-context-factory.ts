/**
 * Browser Context Factory for creating isolated browser contexts with profiles
 */

import { chromium, firefox, webkit, Browser, BrowserContext, Page, Cookie } from 'playwright';
import * as path from 'path';
import { Profile, ProfileSession, ProxySettings } from '../types/profile.types';
import { ProfileManager } from './profile-manager';
import * as speakeasy from 'speakeasy';

export type BrowserType = 'chromium' | 'firefox' | 'webkit';

export interface BrowserContextOptions {
  headless?: boolean;
  slowMo?: number;
  recordVideo?: boolean;
  screenshot?: boolean;
  devtools?: boolean;
  browserType?: BrowserType;
}

export class BrowserContextFactory {
  private profileManager: ProfileManager;
  private contexts: Map<string, BrowserContext> = new Map();
  private browsers: Map<string, Browser> = new Map();
  private profileContextMap: Map<string, string> = new Map();

  constructor(profileManager: ProfileManager) {
    this.profileManager = profileManager;
  }

  /**
   * Create a browser context for a specific profile
   */
  async createContext(
    profile: Profile,
    options: BrowserContextOptions = {}
  ): Promise<BrowserContext> {
    const browserType = options.browserType || 'chromium';
    const browser = await this.getBrowser(browserType, options);

    // Prepare context options
    const contextOptions: any = {
      viewport: profile.settings?.viewport || { width: 1280, height: 720 },
      userAgent: profile.settings?.userAgent || this.getDefaultUserAgent(browserType),
      locale: profile.settings?.locale || 'en-US',
      timezoneId: profile.settings?.timezone || 'America/New_York',
      permissions: ['notifications', 'geolocation'],
      colorScheme: 'light',
      deviceScaleFactor: 1,
      isMobile: false,
      hasTouch: false,
      ignoreHTTPSErrors: true
    };

    // Add proxy if configured
    if (profile.settings?.proxy) {
      contextOptions.proxy = this.configureProxy(profile.settings.proxy);
    }

    // Create persistent context with profile data directory
    const userDataDir = path.join(process.cwd(), 'browser-profiles', profile.metadata.id);
    const context = await (await this.getBrowserLauncher(browserType))
      .launchPersistentContext(userDataDir, {
        ...contextOptions,
        headless: options.headless ?? false,
        slowMo: options.slowMo || 0,
        devtools: options.devtools || false,
        recordVideo: options.recordVideo ? {
          dir: path.join(process.cwd(), 'videos', profile.metadata.id)
        } : undefined
      });

    // Restore session if available
    if (profile.session) {
      await this.restoreSession(context, profile.session);
    }

    // Apply fingerprint modifications if configured
    if (profile.settings?.fingerprint) {
      await this.applyFingerprint(context, profile.settings.fingerprint);
    }

    // Store context reference
    const contextId = `${profile.metadata.id}-${Date.now()}`;
    this.contexts.set(contextId, context);
    this.profileContextMap.set(profile.metadata.id, contextId);

    // Mark profile as active
    this.profileManager.markProfileAsActive(profile.metadata.id);

    return context;
  }

  /**
   * Get browser launcher based on type
   */
  private getBrowserLauncher(type: BrowserType) {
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
   * Get or create browser instance
   */
  private async getBrowser(type: BrowserType, options: BrowserContextOptions): Promise<Browser> {
    if (!this.browsers.has(type)) {
      const launcher = this.getBrowserLauncher(type);
      const browser = await launcher.launch({
        headless: options.headless ?? false,
        slowMo: options.slowMo || 0,
        devtools: options.devtools || false
      });
      this.browsers.set(type, browser);
    }

    return this.browsers.get(type)!;
  }

  /**
   * Get default user agent for browser type
   */
  private getDefaultUserAgent(type: BrowserType): string {
    const userAgents = {
      chromium: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
      firefox: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:120.0) Gecko/20100101 Firefox/120.0',
      webkit: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Safari/605.1.15'
    };

    return userAgents[type];
  }

  /**
   * Configure proxy settings
   */
  private configureProxy(proxy: ProxySettings): any {
    const proxyConfig: any = {
      server: proxy.server
    };

    if (proxy.username && proxy.password) {
      proxyConfig.username = proxy.username;
      proxyConfig.password = proxy.password;
    }

    if (proxy.bypass) {
      proxyConfig.bypass = proxy.bypass.join(',');
    }

    return proxyConfig;
  }

  /**
   * Restore session cookies and storage
   */
  private async restoreSession(context: BrowserContext, session: ProfileSession): Promise<void> {
    // Restore cookies
    if (session.cookies && session.cookies.length > 0) {
      await context.addCookies(session.cookies);
    }

    // Restore localStorage and sessionStorage
    if (session.localStorage || session.sessionStorage) {
      const page = await context.newPage();

      // Navigate to a page to set storage
      await page.goto('https://www.hot100.ai');

      if (session.localStorage) {
        await page.evaluate((storage) => {
          Object.entries(storage).forEach(([key, value]) => {
            window.localStorage.setItem(key, value);
          });
        }, session.localStorage);
      }

      if (session.sessionStorage) {
        await page.evaluate((storage) => {
          Object.entries(storage).forEach(([key, value]) => {
            window.sessionStorage.setItem(key, value);
          });
        }, session.sessionStorage);
      }

      await page.close();
    }
  }

  /**
   * Apply browser fingerprint modifications
   */
  private async applyFingerprint(context: BrowserContext, fingerprint: any): Promise<void> {
    await context.addInitScript(() => {
      // Override navigator properties
      Object.defineProperty(navigator, 'hardwareConcurrency', {
        get: () => fingerprint.hardwareConcurrency || 8
      });

      Object.defineProperty(navigator, 'deviceMemory', {
        get: () => fingerprint.deviceMemory || 8
      });

      // Override WebGL
      if (fingerprint.webgl === false) {
        const getContext = HTMLCanvasElement.prototype.getContext;
        HTMLCanvasElement.prototype.getContext = function(type: any, ...args: any[]) {
          if (type === 'webgl' || type === 'webgl2') {
            return null;
          }
          return getContext.apply(this, [type, ...args] as any);
        };
      }

      // Override plugins
      if (fingerprint.plugins) {
        Object.defineProperty(navigator, 'plugins', {
          get: () => fingerprint.plugins
        });
      }
    });
  }

  /**
   * Save current session from context
   */
  async saveSession(profileId: string): Promise<void> {
    const contextId = this.profileContextMap.get(profileId);
    if (!contextId) return;

    const context = this.contexts.get(contextId);
    if (!context) return;

    const cookies = await context.cookies();

    // Get localStorage and sessionStorage from all pages
    const pages = context.pages();
    let localStorage: Record<string, string> = {};
    let sessionStorage: Record<string, string> = {};

    if (pages.length > 0) {
      const page = pages[0];

      try {
        localStorage = await page.evaluate(() => {
          const items: Record<string, string> = {};
          for (let i = 0; i < window.localStorage.length; i++) {
            const key = window.localStorage.key(i);
            if (key) {
              items[key] = window.localStorage.getItem(key) || '';
            }
          }
          return items;
        });

        sessionStorage = await page.evaluate(() => {
          const items: Record<string, string> = {};
          for (let i = 0; i < window.sessionStorage.length; i++) {
            const key = window.sessionStorage.key(i);
            if (key) {
              items[key] = window.sessionStorage.getItem(key) || '';
            }
          }
          return items;
        });
      } catch {
        // Page might not be on a valid domain
      }
    }

    const session: ProfileSession = {
      cookies,
      localStorage,
      sessionStorage,
      lastUpdated: new Date(),
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000) // 30 days
    };

    await this.profileManager.saveSession(profileId, session);
  }

  /**
   * Close context for a profile
   */
  async closeContext(profileId: string): Promise<void> {
    // Save session before closing
    await this.saveSession(profileId);

    const contextId = this.profileContextMap.get(profileId);
    if (!contextId) return;

    const context = this.contexts.get(contextId);
    if (context) {
      await context.close();
      this.contexts.delete(contextId);
    }

    this.profileContextMap.delete(profileId);
    this.profileManager.markProfileAsInactive(profileId);
  }

  /**
   * Close all contexts
   */
  async closeAll(): Promise<void> {
    // Save all sessions
    for (const profileId of this.profileContextMap.keys()) {
      await this.saveSession(profileId);
    }

    // Close all contexts
    for (const context of this.contexts.values()) {
      await context.close();
    }

    // Close all browsers
    for (const browser of this.browsers.values()) {
      await browser.close();
    }

    this.contexts.clear();
    this.browsers.clear();
    this.profileContextMap.clear();
  }

  /**
   * Get active context for a profile
   */
  getContext(profileId: string): BrowserContext | null {
    const contextId = this.profileContextMap.get(profileId);
    if (!contextId) return null;

    return this.contexts.get(contextId) || null;
  }

  /**
   * Create a new page in profile's context
   */
  async newPage(profileId: string): Promise<Page | null> {
    const context = this.getContext(profileId);
    if (!context) return null;

    return await context.newPage();
  }

  /**
   * Handle authentication with 2FA support
   */
  async handleAuthentication(
    page: Page,
    profile: Profile,
    platform: 'google' | 'x' | 'github'
  ): Promise<boolean> {
    try {
      switch (platform) {
        case 'google':
          return await this.handleGoogleAuth(page, profile);
        case 'x':
          return await this.handleXAuth(page, profile);
        case 'github':
          return await this.handleGithubAuth(page, profile);
        default:
          return false;
      }
    } catch (error) {
      console.error(`Authentication failed for profile ${profile.metadata.id}:`, error);
      return false;
    }
  }

  /**
   * Handle Google authentication
   */
  private async handleGoogleAuth(page: Page, profile: Profile): Promise<boolean> {
    await page.goto('https://accounts.google.com');

    // Enter email
    await page.fill('input[type="email"]', profile.credentials.email);
    await page.click('button:has-text("Next")');

    // Enter password
    await page.waitForSelector('input[type="password"]', { state: 'visible' });
    await page.fill('input[type="password"]', profile.credentials.password);
    await page.click('button:has-text("Next")');

    // Handle 2FA if configured
    if (profile.credentials.totpSecret) {
      try {
        await page.waitForSelector('input[type="tel"]', { timeout: 5000 });

        const token = speakeasy.totp({
          secret: profile.credentials.totpSecret,
          encoding: 'base32'
        });

        await page.fill('input[type="tel"]', token);
        await page.click('button:has-text("Next")');
      } catch {
        // No 2FA prompt or different flow
      }
    }

    // Check if logged in
    await page.waitForURL(/myaccount\.google\.com|mail\.google\.com|google\.com\/search/, {
      timeout: 30000
    });

    return true;
  }

  /**
   * Handle X (Twitter) authentication
   */
  private async handleXAuth(page: Page, profile: Profile): Promise<boolean> {
    await page.goto('https://x.com/login');

    // Enter username
    await page.fill('input[autocomplete="username"]', profile.credentials.email);
    await page.click('button:has-text("Next")');

    // Enter password
    await page.waitForSelector('input[type="password"]', { state: 'visible' });
    await page.fill('input[type="password"]', profile.credentials.password);
    await page.click('button:has-text("Log in")');

    // Handle 2FA if needed
    if (profile.credentials.totpSecret) {
      try {
        await page.waitForSelector('input[inputmode="numeric"]', { timeout: 5000 });

        const token = speakeasy.totp({
          secret: profile.credentials.totpSecret,
          encoding: 'base32'
        });

        await page.fill('input[inputmode="numeric"]', token);
        await page.click('button:has-text("Next")');
      } catch {
        // No 2FA prompt
      }
    }

    // Check if logged in
    await page.waitForURL(/x\.com\/home/, { timeout: 30000 });

    return true;
  }

  /**
   * Handle GitHub authentication
   */
  private async handleGithubAuth(page: Page, profile: Profile): Promise<boolean> {
    await page.goto('https://github.com/login');

    // Enter credentials
    await page.fill('input[name="login"]', profile.credentials.email);
    await page.fill('input[name="password"]', profile.credentials.password);
    await page.click('input[type="submit"]');

    // Handle 2FA if configured
    if (profile.credentials.totpSecret) {
      try {
        await page.waitForSelector('input[name="otp"]', { timeout: 5000 });

        const token = speakeasy.totp({
          secret: profile.credentials.totpSecret,
          encoding: 'base32'
        });

        await page.fill('input[name="otp"]', token);
        await page.click('button[type="submit"]');
      } catch {
        // No 2FA prompt
      }
    }

    // Check if logged in
    await page.waitForURL(/github\.com/, { timeout: 30000 });

    return !page.url().includes('/login');
  }
}