/**
 * Base Scraping Interface
 * Defines standard interface for platform scrapers
 */

import { ScrapingTask } from '../../lib/api-client';
import { ScrapingResult } from '../../lib/platform-registry';

export interface ScrapingContext {
  task: ScrapingTask;
  document: Document;
  window: Window;
}

export interface ScrapedItem {
  id: string;
  title: string;
  description: string;
  url: string;
  thumbnail?: string;
  metadata?: Record<string, any>;
}

export interface PagePagination {
  currentPage: number;
  totalPages: number;
  hasNextPage: boolean;
  itemsPerPage?: number;
  totalItems?: number;
}

/**
 * Base Platform Scraper Interface
 * All platform scrapers should implement this interface
 */
export interface BasePlatformScraper {
  /**
   * Platform identifier
   */
  readonly platformId: string;

  /**
   * Platform display name
   */
  readonly platformName: string;

  /**
   * URL patterns that this scraper handles
   * e.g., ['*://*.hot100.ai/*', '*://hot100.ai/*']
   */
  readonly urlPatterns: string[];

  /**
   * Scrape a list of items from the page
   */
  scrapeList(context: ScrapingContext): Promise<ScrapingResult>;

  /**
   * Scrape detailed information about a specific item
   */
  scrapeDetail?(context: ScrapingContext, itemId: string): Promise<ScrapedItem>;

  /**
   * Scrape metrics/data from the page
   */
  scrapeMetrics?(context: ScrapingContext): Promise<any[]>;
}

/**
 * Helper functions for scrapers
 */
export class ScraperHelpers {
  /**
   * Extract text from an element safely
   */
  static getText(element: Element | null, selector?: string): string {
    if (!element) return '';

    const target = selector ? element.querySelector(selector) : element;
    return target?.textContent?.trim() || '';
  }

  /**
   * Extract attribute from an element
   */
  static getAttr(element: Element | null, attr: string, selector?: string): string {
    if (!element) return '';

    const target = selector ? element.querySelector(selector) : element;
    return (target as HTMLElement)?.getAttribute(attr) || '';
  }

  /**
   * Extract multiple items from a list
   */
  static extractItems<T>(
    container: Element | null,
    itemSelector: string,
    extractor: (item: Element) => T
  ): T[] {
    if (!container) return [];

    const items = container.querySelectorAll(itemSelector);
    const results: T[] = [];

    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      try {
        const extracted = extractor(item);
        if (extracted) {
          results.push(extracted);
        }
      } catch (error) {
        console.warn(`Failed to extract item ${i}:`, error);
      }
    }

    return results;
  }

  /**
   * Generate a unique ID for a scraped item
   */
  static generateId(platformId: string, index: number, extra?: string): string {
    const timestamp = Date.now();
    const random = Math.random().toString(36).substring(2, 8);
    return `${platformId}-${timestamp}-${index}-${random}${extra ? `-${extra}` : ''}`;
  }

  /**
   * Parse pagination info from page
   */
  static parsePagination(
    document: Document,
    selectors: {
      currentPage?: string;
      totalPages?: string;
      nextPage?: string;
    }
  ): PagePagination {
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
  static async waitForElement(
    document: Document,
    selector: string,
    timeout: number = 5000
  ): Promise<Element | null> {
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
  static async scrollToLoad(
    window: Window,
    document: Document,
    maxScrolls: number = 5
  ): Promise<void> {
    for (let i = 0; i < maxScrolls; i++) {
      window.scrollTo(0, document.body.scrollHeight);
      await new Promise(resolve => setTimeout(resolve, 500));
    }
  }

  /**
   * Extract image URL with fallback
   */
  static getImageUrl(element: Element | null, selector?: string): string {
    if (!element) return '';

    const target = selector ? element.querySelector(selector) : element;

    if (!target) return '';

    // Try src attribute
    const src = (target as HTMLElement).getAttribute('src');
    if (src) return src;

    // Try data-src attribute (lazy loading)
    const dataSrc = (target as HTMLElement).getAttribute('data-src');
    if (dataSrc) return dataSrc;

    // Try background-image style
    const style = (target as HTMLElement).getAttribute('style');
    if (style) {
      const match = style.match(/url\(['"]?(.*?)['"]?\)/);
      if (match) return match[1];
    }

    return '';
  }

  /**
   * Clean and normalize text
   */
  static cleanText(text: string): string {
    return text
      .trim()
      .replace(/\s+/g, ' ')
      .replace(/\n/g, ' ')
      .substring(0, 1000); // Limit length
  }

  /**
   * Extract structured data (JSON-LD) from page
   */
  static extractJsonLd(document: Document): any[] {
    const scripts = document.querySelectorAll('script[type="application/ld+json"]');
    const data: any[] = [];

    for (const script of scripts) {
      try {
        const parsed = JSON.parse(script.textContent || '{}');
        data.push(parsed);
      } catch {
        // Ignore invalid JSON
      }
    }

    return data;
  }

  /**
   * Check if element is visible in viewport
   */
  static isElementVisible(element: Element): boolean {
    const rect = element.getBoundingClientRect();
    return (
      rect.top >= 0 &&
      rect.left >= 0 &&
      rect.bottom <= (window.innerHeight || document.documentElement.clientHeight) &&
      rect.right <= (window.innerWidth || document.documentElement.clientWidth)
    );
  }
}

/**
 * Create a standard scraper result
 */
export function createScrapingResult(
  items: ScrapedItem[],
  pagination: Partial<PagePagination> = {}
): ScrapingResult {
  return {
    items,
    pageInfo: {
      currentPage: pagination.currentPage || 1,
      totalPages: pagination.totalPages || 1,
      hasNextPage: pagination.hasNextPage || false,
      ...(pagination.itemsPerPage && { itemsPerPage: pagination.itemsPerPage }),
      ...(pagination.totalItems && { totalItems: pagination.totalItems }),
    } as PagePagination,
  };
}

/**
 * Validate a scraped item
 */
export function validateScrapedItem(item: ScrapedItem): boolean {
  return !!(item.id && item.title && item.url);
}

/**
 * Filter valid items
 */
export function filterValidItems(items: ScrapedItem[]): ScrapedItem[] {
  return items.filter(validateScrapedItem);
}
