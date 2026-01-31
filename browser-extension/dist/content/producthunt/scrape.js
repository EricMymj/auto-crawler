// Content script for platform scraping

"use strict";
(() => {
  async function scrapeProductHunt(task) {
    console.log("\u{1F50D} Scraping ProductHunt for task:", task.id);
    const items = [];
    const possibleSelectors = [
      '[data-test="post-item"]',
      '[data-test="post-item-"',
      'li[class*="styles_item"]',
      'article[class*="Item"]',
      ".styles_item__",
      '[class*="postItem"]',
      '[class*="PostItem"]'
    ];
    for (const selector of possibleSelectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        console.log(`\u2705 Found ${elements.length} items with selector: ${selector}`);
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
        if (items.length > 0) {
          break;
        }
      }
    }
    if (items.length === 0) {
      console.log("\u26A0\uFE0F No items found with standard selectors, trying fallback...");
      const fallbackItems = extractFallbackItems();
      items.push(...fallbackItems);
    }
    console.log(`\u2705 Extracted ${items.length} items from ProductHunt`);
    return {
      items,
      pageInfo: {
        currentPage: 1,
        totalPages: 1,
        hasNextPage: hasPagination()
      }
    };
  }
  function extractProductItem(el, index) {
    const nameSelectors = [
      '[data-test="post-name"]',
      "h2",
      "h3",
      '[class*="productName"]',
      '[class*="postName"]',
      'a[href^="/posts/"]'
    ];
    let nameEl = null;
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
      "p"
    ];
    let taglineEl = null;
    for (const selector of taglineSelectors) {
      taglineEl = el.querySelector(selector);
      if (taglineEl && taglineEl.textContent?.trim()) {
        break;
      }
    }
    const linkSelectors = [
      'a[href^="/posts/"]',
      "a[href]"
    ];
    let linkEl = null;
    for (const selector of linkSelectors) {
      linkEl = el.querySelector(selector);
      if (linkEl && linkEl.href) {
        break;
      }
    }
    const tags = extractTags(el);
    const votes = extractVotes(el);
    const logoSelectors = [
      'img[class*="logo"]',
      'img[alt*="logo"]',
      'img[class*="favicon"]',
      ".styles_logo__",
      "img"
    ];
    let logoEl = null;
    for (const selector of logoSelectors) {
      logoEl = el.querySelector(selector);
      if (logoEl) {
        break;
      }
    }
    const thumbnail = extractImageUrl(logoEl) || "";
    const name = nameEl?.textContent?.trim() || linkEl?.textContent?.trim() || "";
    const tagline = taglineEl?.textContent?.trim() || "";
    const url = linkEl?.href || window.location.href;
    if (!name && !url) {
      return null;
    }
    const absoluteUrl = url.startsWith("http") ? url : `https://www.producthunt.com${url}`;
    return {
      id: `ph-${Date.now()}-${index}`,
      title: cleanText(name),
      description: cleanText(tagline),
      url: absoluteUrl,
      thumbnail,
      metadata: {
        platform: "producthunt",
        scrapedAt: (/* @__PURE__ */ new Date()).toISOString(),
        source: "producthunt.com",
        tags,
        votes
      }
    };
  }
  function extractTags(el) {
    const tags = [];
    const tagSelectors = [
      '[data-test="tag"]',
      '[class*="tag"]',
      'a[href^="/topics/"]'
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
  function extractVotes(el) {
    const voteSelectors = [
      '[data-test="vote-button"]',
      'button[class*="vote"]',
      '[class*="voteCount"]',
      '[class*="votes"]'
    ];
    for (const selector of voteSelectors) {
      const voteEl = el.querySelector(selector);
      if (voteEl) {
        const voteText = voteEl.textContent?.trim();
        if (voteText) {
          const match = voteText.match(/\d+/);
          if (match) {
            return parseInt(match[0], 10);
          }
        }
      }
    }
    return void 0;
  }
  function extractFallbackItems() {
    const items = [];
    const links = document.querySelectorAll('a[href^="/posts/"]');
    for (let i = 0; i < Math.min(links.length, 50); i++) {
      const link = links[i];
      const text = link.textContent?.trim();
      if (!text || text.length < 3) {
        continue;
      }
      const parent = link.closest("li, article, div");
      if (!parent) continue;
      const descEl = parent.querySelector('p, [class*="tagline"], [class*="description"]');
      const description = descEl?.textContent?.trim() || "";
      const href = link.href;
      items.push({
        id: `ph-fallback-${Date.now()}-${i}`,
        title: cleanText(text),
        description: cleanText(description),
        url: href,
        thumbnail: "",
        metadata: {
          platform: "producthunt",
          scrapedAt: (/* @__PURE__ */ new Date()).toISOString(),
          source: "fallback"
        }
      });
    }
    return items;
  }
  function hasPagination() {
    const paginationSelectors = [
      'button[aria-label="Next"]',
      'a[aria-label="Next"]',
      'button[class*="next"]',
      'a[class*="next"]',
      '[class*="pagination"]'
    ];
    for (const selector of paginationSelectors) {
      const el = document.querySelector(selector);
      if (el) {
        return true;
      }
    }
    return false;
  }
  function extractImageUrl(el) {
    if (!el) return "";
    const src = el.getAttribute("src");
    if (src) return src;
    const dataSrc = el.getAttribute("data-src");
    if (dataSrc) return dataSrc;
    const style = el.getAttribute("style");
    if (style) {
      const match = style.match(/url\(['"]?(.*?)['"]?\)/);
      if (match) return match[1];
    }
    return "";
  }
  function cleanText(text) {
    return text.trim().replace(/\s+/g, " ").replace(/\n/g, " ").substring(0, 500);
  }
  const producthuntPlatform = {
    platformId: "producthunt",
    platformName: "Product Hunt",
    urlPatterns: [
      "*://*.producthunt.com/*",
      "*://producthunt.com/*"
    ],
    scrape: scrapeProductHunt
  };
  if (typeof window !== "undefined") {
    window.__producthunt_scraper__ = producthuntPlatform;
    console.log("\u2705 ProductHunt scraper loaded");
  }
})();
//# sourceMappingURL=scrape.js.map
