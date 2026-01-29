/**
 * Platform Registry for Browser Extension
 * Auto-discovers and manages platform-specific scraping scripts
 */

import { ScrapingTask } from './api-client';

export interface PlatformScript {
  platformId: string;
  platformName: string;
  urlPatterns: string[];
  scrape: (task: ScrapingTask) => Promise<ScrapingResult>;
}

export interface ScrapingResult {
  items: Array<{
    id: string;
    title: string;
    description: string;
    url: string;
    thumbnail?: string;
    metadata?: Record<string, any>;
  }>;
  pageInfo: {
    currentPage: number;
    totalPages: number;
    hasNextPage: boolean;
  };
}

/**
 * Platform Registry
 * Manages registration and retrieval of platform scrapers
 */
export class PlatformRegistry {
  private platforms: Map<string, PlatformScript> = new Map();

  constructor() {
    this.initializeBuiltIn();
  }

  /**
   * Initialize built-in platform scrapers
   */
  private async initializeBuiltIn(): Promise<void> {
    // For MVP, we'll manually register built-in platforms
    // In the future, this can be auto-discovered from file system
    console.log('📋 Initializing built-in platform scrapers...');

    // Hot100.ai will be registered when its script is loaded
    // ProductHunt will be registered when its script is loaded
    // Twitter will be registered when its script is loaded
    // LinkedIn will be registered when its script is loaded
  }

  /**
   * Register a platform scraper
   */
  register(script: PlatformScript): void {
    this.platforms.set(script.platformId, script);
    console.log(`✅ Registered platform: ${script.platformName} (${script.platformId})`);
  }

  /**
   * Get a platform scraper by ID
   */
  get(platformId: string): PlatformScript | undefined {
    return this.platforms.get(platformId);
  }

  /**
   * Get platform by URL
   * Matches the current tab URL to a platform
   */
  getPlatformByUrl(url: string): PlatformScript | undefined {
    for (const platform of this.platforms.values()) {
      for (const pattern of platform.urlPatterns) {
        if (this.urlMatchesPattern(url, pattern)) {
          return platform;
        }
      }
    }
    return undefined;
  }

  /**
   * Check if URL matches a pattern
   */
  private urlMatchesPattern(url: string, pattern: string): boolean {
    // Simple pattern matching (supports wildcards)
    const regexPattern = pattern
      .replace(/\*/g, '.*')
      .replace(/\?/g, '.');

    try {
      const regex = new RegExp(`^${regexPattern}$`);
      return regex.test(url);
    } catch {
      return false;
    }
  }

  /**
   * Get all registered platforms
   */
  getAllPlatforms(): PlatformScript[] {
    return Array.from(this.platforms.values());
  }

  /**
   * Get all platform IDs
   */
  getPlatformIds(): string[] {
    return Array.from(this.platforms.keys());
  }

  /**
   * Check if a platform is registered
   */
  has(platformId: string): boolean {
    return this.platforms.has(platformId);
  }

  /**
   * Unregister a platform
   */
  unregister(platformId: string): boolean {
    return this.platforms.delete(platformId);
  }

  /**
   * Clear all platforms
   */
  clear(): void {
    this.platforms.clear();
  }

  /**
   * Get platform count
   */
  get count(): number {
    return this.platforms.size;
  }
}

// Global registry instance
let globalRegistry: PlatformRegistry | null = null;

/**
 * Get or create the global platform registry
 */
export function getPlatformRegistry(): PlatformRegistry {
  if (!globalRegistry) {
    globalRegistry = new PlatformRegistry();
  }
  return globalRegistry;
}

/**
 * Register a platform scraper (convenience function)
 */
export function registerPlatform(script: PlatformScript): void {
  const registry = getPlatformRegistry();
  registry.register(script);
}
