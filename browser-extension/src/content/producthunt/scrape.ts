/**
 * ProductHunt Platform Scraper
 * Scrapes product listings from ProductHunt
 */

import { ScrapingTask } from '../../lib/api-client';
import { ScrapingResult, PlatformScript } from '../../lib/platform-registry';

/**
 * Scrape ProductHunt product listings
 * This function runs in the content script context
 */
export async function scrapeProductHunt(task: ScrapingTask): Promise<ScrapingResult> {
  console.log('🔍 Scraping ProductHunt for task:', task.id);

  const items: ScrapingResult['items'] = [];

  // ProductHunt specific selectors (may change over time)
  const possibleSelectors = [
    '[data-test="post-item"]',
    '[data-test="post-item-"',
    'li[class*="styles_item"]',
    'article[class*="Item"]',
    '.styles_item__',
    '[class*="postItem"]',
    '[class*="PostItem"]',
  ];

  // Try each selector until we find results
  for (const selector of possibleSelectors) {
    const elements = document.querySelectorAll(selector);

    if (elements.length > 0) {
      console.log(`✅ Found ${elements.length} items with selector: ${selector}`);

      // Extract data from each item
      for (let i = 0; i < Math.min(elements.length, 50); i++) {
        const el = elements[i];

        try {
          const item = extractProductItem(el, i);
          if (item) {
            items.push(item);
          }
        } catch (error) {
          console.warn(`Failed to extract item ${i}:`, error);
        }
      }

      // If we found items, break
      if (items.length > 0) {
        break;
      }
    }
  }

  // Fallback: Try to extract from common structures
  if (items.length === 0) {
    console.log('⚠️ No items found with standard selectors, trying fallback...');
    const fallbackItems = extractFallbackItems();
    items.push(...fallbackItems);
  }

  console.log(`✅ Extracted ${items.length} items from ProductHunt`);

  return {
    items,
    pageInfo: {
      currentPage: 1,
      totalPages: 1,
      hasNextPage: hasPagination(),
    },
  };
}

/**
 * Extract product item data from an element
 */
function extractProductItem(el: Element, index: number): ScrapingResult['items'][number] | null {
  // ProductHunt specific structure
  const nameSelectors = [
    '[data-test="post-name"]',
    'h2',
    'h3',
    '[class*="productName"]',
    '[class*="postName"]',
    'a[href^="/posts/"]',
  ];

  let nameEl: Element | null = null;
  for (const selector of nameSelectors) {
    nameEl = el.querySelector(selector);
    if (nameEl && nameEl.textContent?.trim()) {
      break;
    }
  }

  const taglineSelectors = [
    '[data-test="post-tagline"]',
    '[data-test="tagline"]',
    '[class*="tagline"]',
    '[class*="description"]',
    'p',
  ];

  let taglineEl: Element | null = null;
  for (const selector of taglineSelectors) {
    taglineEl = el.querySelector(selector);
    if (taglineEl && taglineEl.textContent?.trim()) {
      break;
    }
  }

  const linkSelectors = [
    'a[href^="/posts/"]',
    'a[href]',
  ];

  let linkEl: Element | null = null;
  for (const selector of linkSelectors) {
    linkEl = el.querySelector(selector);
    if (linkEl && (linkEl as HTMLAnchorElement).href) {
      break;
    }
  }

  // Extract tags/topics
  const tags = extractTags(el);

  // Extract votes count
  const votes = extractVotes(el);

  // Extract logo/favicon
  const logoSelectors = [
    'img[class*="logo"]',
    'img[alt*="logo"]',
    'img[class*="favicon"]',
    '.styles_logo__',
    'img',
  ];

  let logoEl: Element | null = null;
  for (const selector of logoSelectors) {
    logoEl = el.querySelector(selector);
    if (logoEl) {
      break;
    }
  }

  const thumbnail = extractImageUrl(logoEl) || '';

  // Extract data
  const name = nameEl?.textContent?.trim() || linkEl?.textContent?.trim() || '';
  const tagline = taglineEl?.textContent?.trim() || '';
  const url = (linkEl as HTMLAnchorElement)?.href || window.location.href;

  // Validate we have minimum required data
  if (!name && !url) {
    return null;
  }

  // Make URL absolute if it's relative
  const absoluteUrl = url.startsWith('http')
    ? url
    : `https://www.producthunt.com${url}`;

  return {
    id: `ph-${Date.now()}-${index}`,
    title: cleanText(name),
    description: cleanText(tagline),
    url: absoluteUrl,
    thumbnail: thumbnail,
    metadata: {
      platform: 'producthunt',
      scrapedAt: new Date().toISOString(),
      source: 'producthunt.com',
      tags: tags,
      votes: votes,
    },
  };
}

/**
 * Extract tags from product element
 */
function extractTags(el: Element): string[] {
  const tags: string[] = [];

  const tagSelectors = [
    '[data-test="tag"]',
    '[class*="tag"]',
    'a[href^="/topics/"]',
  ];

  for (const selector of tagSelectors) {
    const tagEls = el.querySelectorAll(selector);
    for (const tagEl of tagEls) {
      const tag = tagEl.textContent?.trim();
      if (tag && !tags.includes(tag)) {
        tags.push(tag);
      }
    }

    if (tags.length > 0) {
      break;
    }
  }

  return tags;
}

/**
 * Extract vote count from product element
 */
function extractVotes(el: Element): number | undefined {
  const voteSelectors = [
    '[data-test="vote-button"]',
    'button[class*="vote"]',
    '[class*="voteCount"]',
    '[class*="votes"]',
  ];

  for (const selector of voteSelectors) {
    const voteEl = el.querySelector(selector);
    if (voteEl) {
      const voteText = voteEl.textContent?.trim();
      if (voteText) {
        // Extract number from text (e.g., "123 votes", "123")
        const match = voteText.match(/\d+/);
        if (match) {
          return parseInt(match[0], 10);
        }
      }
    }
  }

  return undefined;
}

/**
 * Extract fallback items from page structure
 */
function extractFallbackItems(): ScrapingResult['items'] {
  const items: ScrapingResult['items'] = [];

  // Look for post links
  const links = document.querySelectorAll('a[href^="/posts/"]');

  for (let i = 0; i < Math.min(links.length, 50); i++) {
    const link = links[i];

    const text = link.textContent?.trim();
    if (!text || text.length < 3) {
      continue;
    }

    // Look for parent container
    const parent = link.closest('li, article, div');
    if (!parent) continue;

    // Try to find description
    const descEl = parent.querySelector('p, [class*="tagline"], [class*="description"]');
    const description = descEl?.textContent?.trim() || '';

    const href = (link as HTMLAnchorElement).href;

    items.push({
      id: `ph-fallback-${Date.now()}-${i}`,
      title: cleanText(text),
      description: cleanText(description),
      url: href,
      thumbnail: '',
      metadata: {
        platform: 'producthunt',
        scrapedAt: new Date().toISOString(),
        source: 'fallback',
      },
    });
  }

  return items;
}

/**
 * Check if page has pagination
 */
function hasPagination(): boolean {
  const paginationSelectors = [
    'button[aria-label="Next"]',
    'a[aria-label="Next"]',
    'button[class*="next"]',
    'a[class*="next"]',
    '[class*="pagination"]',
  ];

  for (const selector of paginationSelectors) {
    const el = document.querySelector(selector);
    if (el) {
      return true;
    }
  }

  return false;
}

/**
 * Extract image URL from element
 */
function extractImageUrl(el: Element | null): string {
  if (!el) return '';

  // Try src attribute
  const src = el.getAttribute('src');
  if (src) return src;

  // Try data-src (lazy loading)
  const dataSrc = el.getAttribute('data-src');
  if (dataSrc) return dataSrc;

  // Try background image in style
  const style = el.getAttribute('style');
  if (style) {
    const match = style.match(/url\(['"]?(.*?)['"]?\)/);
    if (match) return match[1];
  }

  return '';
}

/**
 * Clean and normalize text
 */
function cleanText(text: string): string {
  return text
    .trim()
    .replace(/\s+/g, ' ')
    .replace(/\n/g, ' ')
    .substring(0, 500);
}

/**
 * Platform registration
 * Note: Not using 'export' since this script is injected
 * and registers itself globally on window object
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const producthuntPlatform: PlatformScript = {
  platformId: 'producthunt',
  platformName: 'Product Hunt',
  urlPatterns: [
    '*://*.producthunt.com/*',
    '*://producthunt.com/*',
  ],
  scrape: scrapeProductHunt,
};

// Auto-register on load
if (typeof window !== 'undefined') {
  // Register with global registry
  (window as any).__producthunt_scraper__ = producthuntPlatform;

  console.log('✅ ProductHunt scraper loaded');
}
