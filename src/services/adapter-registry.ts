/**
 * Adapter Registry
 * Auto-discovers and manages platform adapters
 */

import { glob } from 'glob';
import { PlatformAdapter } from '../types/platform.types';
import { ScrapingCapabilities, PlatformScrapingInfo } from '../types/scraping.types';

/**
 * Adapter Registry
 * Manages platform adapter registration, discovery, and lookup
 */
export class AdapterRegistry {
  private adapters: Map<string, PlatformAdapter> = new Map();
  private initialized: boolean = false;

  /**
   * Auto-discover and register all adapters from the adapters directory
   */
  async autoDiscover(adapterDir: string = './src/adapters/*-adapter.ts'): Promise<void> {
    if (this.initialized) {
      console.log('Adapter registry already initialized');
      return;
    }

    try {
      console.log('🔍 Discovering platform adapters...');

      // Find all adapter files
      const adapterFiles = await glob(adapterDir);

      if (adapterFiles.length === 0) {
        console.warn('⚠️  No adapter files found in', adapterDir);
        return;
      }

      // Load and register each adapter
      for (const file of adapterFiles) {
        try {
          // Convert file path to module path
          const modulePath = this.filePathToModulePath(file);
          const module = await import(modulePath);

          // Get the adapter class (default export or named export)
          const AdapterClass = module.default || module[Object.keys(module)[0]];

          if (AdapterClass && typeof AdapterClass === 'function') {
            const adapter = new AdapterClass();
            this.register(adapter);
          } else {
            console.warn(`⚠️  No valid export found in ${file}`);
          }
        } catch (error) {
          console.error(`❌ Failed to load adapter from ${file}:`, error);
        }
      }

      this.initialized = true;
      console.log(`✅ Registered ${this.adapters.size} platform adapters`);
    } catch (error) {
      console.error('❌ Error during adapter discovery:', error);
      throw error;
    }
  }

  /**
   * Register a platform adapter
   */
  register(adapter: PlatformAdapter): void {
    if (!adapter.platformId) {
      throw new Error('Adapter must have a platformId');
    }

    if (this.adapters.has(adapter.platformId)) {
      console.warn(`⚠️  Adapter ${adapter.platformId} already registered, overwriting`);
    }

    this.adapters.set(adapter.platformId, adapter);
    console.log(`✅ Registered: ${adapter.platformName} (${adapter.platformId})`);
  }

  /**
   * Unregister a platform adapter
   */
  unregister(platformId: string): boolean {
    const existed = this.adapters.delete(platformId);
    if (existed) {
      console.log(`🗑️  Unregistered: ${platformId}`);
    }
    return existed;
  }

  /**
   * Get a specific adapter by platform ID
   */
  get(platformId: string): PlatformAdapter | undefined {
    return this.adapters.get(platformId);
  }

  /**
   * Check if a platform is registered
   */
  has(platformId: string): boolean {
    return this.adapters.has(platformId);
  }

  /**
   * Get all registered adapters
   */
  list(): PlatformAdapter[] {
    return Array.from(this.adapters.values());
  }

  /**
   * Get all platform IDs
   */
  getPlatformIds(): string[] {
    return Array.from(this.adapters.keys());
  }

  /**
   * Get scraping capabilities for a platform
   */
  getScrapingCapabilities(platformId: string): ScrapingCapabilities | null {
    const adapter = this.adapters.get(platformId);
    if (!adapter) {
      return null;
    }

    return this.extractScrapingCapabilities(adapter);
  }

  /**
   * Get all platforms with their scraping info
   */
  getPlatformInfo(): PlatformScrapingInfo[] {
    return Array.from(this.adapters.values()).map((adapter) => ({
      id: adapter.platformId,
      name: adapter.platformName,
      type: adapter.platformType,
      capabilities: this.extractScrapingCapabilities(adapter),
      requiresAuth: true, // Most platforms require auth
    }));
  }

  /**
   * Get platforms that support a specific action
   */
  getPlatformsByCapability(capability: keyof ScrapingCapabilities): PlatformScrapingInfo[] {
    return this.getPlatformInfo().filter(info => info.capabilities[capability]);
  }

  /**
   * Get adapter for a specific URL
   * Matches URL patterns to find the appropriate adapter
   */
  getAdapterForUrl(url: string): PlatformAdapter | null {
    const urlObj = new URL(url);
    const hostname = urlObj.hostname.toLowerCase();

    // Try to find adapter by matching hostname
    for (const adapter of Array.from(this.adapters.values())) {
      // Check if platformId matches hostname
      if (hostname.includes(adapter.platformId.toLowerCase())) {
        return adapter;
      }
    }

    return null;
  }

  /**
   * Validate if a platform can perform an action
   */
  canPerformAction(platformId: string, action: string): boolean {
    const capabilities = this.getScrapingCapabilities(platformId);
    if (!capabilities) {
      return false;
    }

    switch (action) {
      case 'scrape-list':
        return capabilities.scrapeList;
      case 'scrape-detail':
        return capabilities.scrapeDetail;
      case 'scrape-metrics':
        return capabilities.scrapeMetrics;
      default:
        return false;
    }
  }

  /**
   * Get registry statistics
   */
  getStatistics(): {
    totalAdapters: number;
    byType: Record<string, number>;
    platforms: string[];
  } {
    const adapters = this.list();
    const byType: Record<string, number> = {};

    for (const adapter of adapters) {
      byType[adapter.platformType] = (byType[adapter.platformType] || 0) + 1;
    }

    return {
      totalAdapters: adapters.length,
      byType,
      platforms: this.getPlatformIds(),
    };
  }

  /**
   * Extract scraping capabilities from adapter
   */
  private extractScrapingCapabilities(adapter: PlatformAdapter): ScrapingCapabilities {
    const caps = adapter.capabilities;

    return {
      scrapeList: caps.supportsScheduling || false, // Assume platforms with scheduling have lists
      scrapeDetail: true, // Most platforms support detail views
      scrapeMetrics: false, // Default to false
      maxItemsPerPage: caps.rateLimits?.postsPerDay || 20,
      supportedFilters: [],
      rateLimit: caps.rateLimits ? {
        requests: caps.rateLimits.postsPerHour || 60,
        perMinutes: 60,
      } : undefined,
    };
  }

  /**
   * Convert file path to module path for dynamic import
   */
  private filePathToModulePath(filePath: string): string {
    // filePath is like 'src/adapters/twitter-adapter.ts'
    // We're in src/services/adapter-registry.ts
    // So we need '../adapters/twitter-adapter'

    // Remove 'src/' prefix and '.ts' extension
    const relativePath = filePath.replace(/^src\//, '').replace(/\.ts$/, '');

    // Add '../' to go up from services/ directory
    return '../' + relativePath;
  }

  /**
   * Clear all registered adapters (useful for testing)
   */
  clear(): void {
    this.adapters.clear();
    this.initialized = false;
  }

  /**
   * Reset and re-discover adapters
   */
  async reset(adapterDir?: string): Promise<void> {
    this.clear();
    await this.autoDiscover(adapterDir);
  }
}

// Global singleton instance
export const adapterRegistry = new AdapterRegistry();

// Auto-initialize if this module is imported
export async function initializeRegistry(adapterDir?: string): Promise<void> {
  await adapterRegistry.autoDiscover(adapterDir);
}
