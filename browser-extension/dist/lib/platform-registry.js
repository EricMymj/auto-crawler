/**
 * Platform Registry for Browser Extension
 * Auto-discovers and manages platform-specific scraping scripts
 */
/**
 * Platform Registry
 * Manages registration and retrieval of platform scrapers
 */
export class PlatformRegistry {
    constructor() {
        this.platforms = new Map();
        this.initializeBuiltIn();
    }
    /**
     * Initialize built-in platform scrapers
     */
    async initializeBuiltIn() {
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
    register(script) {
        this.platforms.set(script.platformId, script);
        console.log(`✅ Registered platform: ${script.platformName} (${script.platformId})`);
    }
    /**
     * Get a platform scraper by ID
     */
    get(platformId) {
        return this.platforms.get(platformId);
    }
    /**
     * Get platform by URL
     * Matches the current tab URL to a platform
     */
    getPlatformByUrl(url) {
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
    urlMatchesPattern(url, pattern) {
        // Simple pattern matching (supports wildcards)
        const regexPattern = pattern
            .replace(/\*/g, '.*')
            .replace(/\?/g, '.');
        try {
            const regex = new RegExp(`^${regexPattern}$`);
            return regex.test(url);
        }
        catch {
            return false;
        }
    }
    /**
     * Get all registered platforms
     */
    getAllPlatforms() {
        return Array.from(this.platforms.values());
    }
    /**
     * Get all platform IDs
     */
    getPlatformIds() {
        return Array.from(this.platforms.keys());
    }
    /**
     * Check if a platform is registered
     */
    has(platformId) {
        return this.platforms.has(platformId);
    }
    /**
     * Unregister a platform
     */
    unregister(platformId) {
        return this.platforms.delete(platformId);
    }
    /**
     * Clear all platforms
     */
    clear() {
        this.platforms.clear();
    }
    /**
     * Get platform count
     */
    get count() {
        return this.platforms.size;
    }
}
// Global registry instance
let globalRegistry = null;
/**
 * Get or create the global platform registry
 */
export function getPlatformRegistry() {
    if (!globalRegistry) {
        globalRegistry = new PlatformRegistry();
    }
    return globalRegistry;
}
/**
 * Register a platform scraper (convenience function)
 */
export function registerPlatform(script) {
    const registry = getPlatformRegistry();
    registry.register(script);
}
//# sourceMappingURL=platform-registry.js.map