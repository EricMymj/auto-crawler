/**
 * Base Scraping Interface
 * Defines standard interface for platform scrapers
 */
/**
 * Helper functions for scrapers
 */
export class ScraperHelpers {
    /**
     * Extract text from an element safely
     */
    static getText(element, selector) {
        if (!element)
            return '';
        const target = selector ? element.querySelector(selector) : element;
        return target?.textContent?.trim() || '';
    }
    /**
     * Extract attribute from an element
     */
    static getAttr(element, attr, selector) {
        if (!element)
            return '';
        const target = selector ? element.querySelector(selector) : element;
        return target?.getAttribute(attr) || '';
    }
    /**
     * Extract multiple items from a list
     */
    static extractItems(container, itemSelector, extractor) {
        if (!container)
            return [];
        const items = container.querySelectorAll(itemSelector);
        const results = [];
        for (let i = 0; i < items.length; i++) {
            const item = items[i];
            try {
                const extracted = extractor(item);
                if (extracted) {
                    results.push(extracted);
                }
            }
            catch (error) {
                console.warn(`Failed to extract item ${i}:`, error);
            }
        }
        return results;
    }
    /**
     * Generate a unique ID for a scraped item
     */
    static generateId(platformId, index, extra) {
        const timestamp = Date.now();
        const random = Math.random().toString(36).substring(2, 8);
        return `${platformId}-${timestamp}-${index}-${random}${extra ? `-${extra}` : ''}`;
    }
    /**
     * Parse pagination info from page
     */
    static parsePagination(document, selectors) {
        const currentPageEl = selectors.currentPage
            ? document.querySelector(selectors.currentPage)
            : null;
        const totalPagesEl = selectors.totalPages
            ? document.querySelector(selectors.totalPages)
            : null;
        const hasNextPageEl = selectors.nextPage
            ? document.querySelector(selectors.nextPage)
            : null;
        const currentPage = currentPageEl
            ? parseInt(currentPageEl.textContent || '1', 10)
            : 1;
        const totalPages = totalPagesEl
            ? parseInt(totalPagesEl.textContent || '1', 10)
            : 1;
        const hasNextPage = hasNextPageEl !== null;
        return {
            currentPage,
            totalPages,
            hasNextPage,
        };
    }
    /**
     * Wait for an element to appear on the page
     */
    static async waitForElement(document, selector, timeout = 5000) {
        const startTime = Date.now();
        while (Date.now() - startTime < timeout) {
            const element = document.querySelector(selector);
            if (element) {
                return element;
            }
            await new Promise(resolve => setTimeout(resolve, 100));
        }
        return null;
    }
    /**
     * Scroll to load more content (lazy loading)
     */
    static async scrollToLoad(window, document, maxScrolls = 5) {
        for (let i = 0; i < maxScrolls; i++) {
            window.scrollTo(0, document.body.scrollHeight);
            await new Promise(resolve => setTimeout(resolve, 500));
        }
    }
    /**
     * Extract image URL with fallback
     */
    static getImageUrl(element, selector) {
        if (!element)
            return '';
        const target = selector ? element.querySelector(selector) : element;
        if (!target)
            return '';
        // Try src attribute
        const src = target.getAttribute('src');
        if (src)
            return src;
        // Try data-src attribute (lazy loading)
        const dataSrc = target.getAttribute('data-src');
        if (dataSrc)
            return dataSrc;
        // Try background-image style
        const style = target.getAttribute('style');
        if (style) {
            const match = style.match(/url\(['"]?(.*?)['"]?\)/);
            if (match)
                return match[1];
        }
        return '';
    }
    /**
     * Clean and normalize text
     */
    static cleanText(text) {
        return text
            .trim()
            .replace(/\s+/g, ' ')
            .replace(/\n/g, ' ')
            .substring(0, 1000); // Limit length
    }
    /**
     * Extract structured data (JSON-LD) from page
     */
    static extractJsonLd(document) {
        const scripts = document.querySelectorAll('script[type="application/ld+json"]');
        const data = [];
        for (const script of scripts) {
            try {
                const parsed = JSON.parse(script.textContent || '{}');
                data.push(parsed);
            }
            catch {
                // Ignore invalid JSON
            }
        }
        return data;
    }
    /**
     * Check if element is visible in viewport
     */
    static isElementVisible(element) {
        const rect = element.getBoundingClientRect();
        return (rect.top >= 0 &&
            rect.left >= 0 &&
            rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
            rect.right <= (window.innerWidth || document.documentElement.clientWidth));
    }
}
/**
 * Create a standard scraper result
 */
export function createScrapingResult(items, pagination = {}) {
    return {
        items,
        pageInfo: {
            currentPage: pagination.currentPage || 1,
            totalPages: pagination.totalPages || 1,
            hasNextPage: pagination.hasNextPage || false,
            ...(pagination.itemsPerPage && { itemsPerPage: pagination.itemsPerPage }),
            ...(pagination.totalItems && { totalItems: pagination.totalItems }),
        },
    };
}
/**
 * Validate a scraped item
 */
export function validateScrapedItem(item) {
    return !!(item.id && item.title && item.url);
}
/**
 * Filter valid items
 */
export function filterValidItems(items) {
    return items.filter(validateScrapedItem);
}
//# sourceMappingURL=scraping-interface.js.map