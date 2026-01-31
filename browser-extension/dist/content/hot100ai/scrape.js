/**
 * Hot100.ai Platform Scraper
 * Scrapes product listings from hot100.ai
 */
/**
 * Scrape Hot100.ai product listings
 * This function runs in the content script context
 */
export async function scrapeHot100AI(task) {
    console.log('🔍 Scraping Hot100.ai for task:', task.id);
    const items = [];
    // Hot100.ai uses various possible selectors for product cards
    const possibleSelectors = [
        '[data-item]',
        '.item',
        '.listing',
        '.product-card',
        '.post',
        'article',
        '[class*="card"]',
        '[class*="item"]',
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
                    const item = extractItemData(el, i);
                    if (item) {
                        items.push(item);
                    }
                }
                catch (error) {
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
    console.log(`✅ Extracted ${items.length} items from Hot100.ai`);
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
 * Extract item data from an element
 */
function extractItemData(el, index) {
    // Try different selectors for title
    const titleSelectors = [
        '.title',
        'h2',
        'h3',
        '[class*="title"]',
        '[class*="name"]',
        'a[href]',
    ];
    let titleEl = null;
    for (const selector of titleSelectors) {
        titleEl = el.querySelector(selector);
        if (titleEl && titleEl.textContent?.trim()) {
            break;
        }
    }
    // Try different selectors for description
    const descSelectors = [
        '.description',
        'p',
        '[class*="desc"]',
        '[class*="summary"]',
        '[class*="content"]',
    ];
    let descEl = null;
    for (const selector of descSelectors) {
        descEl = el.querySelector(selector);
        if (descEl && descEl.textContent?.trim()) {
            break;
        }
    }
    // Try different selectors for link
    const linkSelectors = [
        'a[href]',
        '[href]',
    ];
    let linkEl = null;
    for (const selector of linkSelectors) {
        linkEl = el.querySelector(selector);
        if (linkEl && linkEl.href) {
            break;
        }
    }
    // Try different selectors for image
    const imgSelectors = [
        'img',
        '[class*="thumb"]',
        '[class*="image"]',
        '[class*="avatar"]',
    ];
    let imgEl = null;
    for (const selector of imgSelectors) {
        imgEl = el.querySelector(selector);
        if (imgEl) {
            break;
        }
    }
    // Extract data
    const title = titleEl?.textContent?.trim() || linkEl?.textContent?.trim() || '';
    const description = descEl?.textContent?.trim() || '';
    const url = linkEl?.href || window.location.href;
    const thumbnail = extractImageUrl(imgEl) || '';
    // Validate we have minimum required data
    if (!title && !url) {
        return null;
    }
    return {
        id: `hot100ai-${Date.now()}-${index}`,
        title: cleanText(title),
        description: cleanText(description),
        url: url,
        thumbnail: thumbnail,
        metadata: {
            platform: 'hot100ai',
            scrapedAt: new Date().toISOString(),
            source: 'hot100.ai',
        },
    };
}
/**
 * Extract fallback items from page structure
 */
function extractFallbackItems() {
    const items = [];
    // Look for any links with substantial content
    const links = document.querySelectorAll('a[href]');
    for (let i = 0; i < Math.min(links.length, 50); i++) {
        const link = links[i];
        // Skip navigation links
        const href = link.href;
        if (href.includes('#') || href.includes('login') || href.includes('signup')) {
            continue;
        }
        const text = link.textContent?.trim();
        if (!text || text.length < 10) {
            continue;
        }
        // Look for parent container with more info
        const parent = link.closest('div, article, section, li');
        if (!parent)
            continue;
        const descriptionEl = parent.querySelector('p, div[class*="desc"]');
        const description = descriptionEl?.textContent?.trim() || '';
        items.push({
            id: `hot100ai-fallback-${Date.now()}-${i}`,
            title: cleanText(text),
            description: cleanText(description),
            url: href,
            thumbnail: '',
            metadata: {
                platform: 'hot100ai',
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
function hasPagination() {
    const paginationSelectors = [
        '.pagination',
        '.pager',
        '[class*="pagination"]',
        '[class*="pager"]',
        'a[rel="next"]',
        'button[class*="next"]',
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
function extractImageUrl(el) {
    if (!el)
        return '';
    // Try src attribute
    const src = el.getAttribute('src');
    if (src)
        return src;
    // Try data-src (lazy loading)
    const dataSrc = el.getAttribute('data-src');
    if (dataSrc)
        return dataSrc;
    // Try background image in style
    const style = el.getAttribute('style');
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
function cleanText(text) {
    return text
        .trim()
        .replace(/\s+/g, ' ')
        .replace(/\n/g, ' ')
        .substring(0, 500);
}
/**
 * Platform registration
 */
export const hot100aiPlatform = {
    platformId: 'hot100ai',
    platformName: 'Hot100.ai',
    urlPatterns: [
        '*://*.hot100.ai/*',
        '*://hot100.ai/*',
    ],
    scrape: scrapeHot100AI,
};
// Auto-register on load
if (typeof window !== 'undefined') {
    // Register with global registry
    window.__hot100ai_scraper__ = hot100aiPlatform;
    console.log('✅ Hot100.ai scraper loaded');
}
//# sourceMappingURL=scrape.js.map