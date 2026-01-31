// Content script for platform scraping

"use strict";
(() => {
  async function scrapeHot100AI(task) {
    console.log("\u{1F50D} Scraping Hot100.ai for task:", task.id);
    const items = [];
    const possibleSelectors = [
      "[data-item]",
      ".item",
      ".listing",
      ".product-card",
      ".post",
      "article",
      '[class*="card"]',
      '[class*="item"]'
    ];
    for (const selector of possibleSelectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        console.log(`\u2705 Found ${elements.length} items with selector: ${selector}`);
        for (let i = 0; i < Math.min(elements.length, 50); i++) {
          const el = elements[i];
          try {
            const item = extractItemData(el, i);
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
    console.log(`\u2705 Extracted ${items.length} items from Hot100.ai`);
    return {
      items,
      pageInfo: {
        currentPage: 1,
        totalPages: 1,
        hasNextPage: hasPagination()
      }
    };
  }
  function extractItemData(el, index) {
    const titleSelectors = [
      ".title",
      "h2",
      "h3",
      '[class*="title"]',
      '[class*="name"]',
      "a[href]"
    ];
    let titleEl = null;
    for (const selector of titleSelectors) {
      titleEl = el.querySelector(selector);
      if (titleEl && titleEl.textContent?.trim()) {
        break;
      }
    }
    const descSelectors = [
      ".description",
      "p",
      '[class*="desc"]',
      '[class*="summary"]',
      '[class*="content"]'
    ];
    let descEl = null;
    for (const selector of descSelectors) {
      descEl = el.querySelector(selector);
      if (descEl && descEl.textContent?.trim()) {
        break;
      }
    }
    const linkSelectors = [
      "a[href]",
      "[href]"
    ];
    let linkEl = null;
    for (const selector of linkSelectors) {
      linkEl = el.querySelector(selector);
      if (linkEl && linkEl.href) {
        break;
      }
    }
    const imgSelectors = [
      "img",
      '[class*="thumb"]',
      '[class*="image"]',
      '[class*="avatar"]'
    ];
    let imgEl = null;
    for (const selector of imgSelectors) {
      imgEl = el.querySelector(selector);
      if (imgEl) {
        break;
      }
    }
    const title = titleEl?.textContent?.trim() || linkEl?.textContent?.trim() || "";
    const description = descEl?.textContent?.trim() || "";
    const url = linkEl?.href || window.location.href;
    const thumbnail = extractImageUrl(imgEl) || "";
    if (!title && !url) {
      return null;
    }
    return {
      id: `hot100ai-${Date.now()}-${index}`,
      title: cleanText(title),
      description: cleanText(description),
      url,
      thumbnail,
      metadata: {
        platform: "hot100ai",
        scrapedAt: (/* @__PURE__ */ new Date()).toISOString(),
        source: "hot100.ai"
      }
    };
  }
  function extractFallbackItems() {
    const items = [];
    const links = document.querySelectorAll("a[href]");
    for (let i = 0; i < Math.min(links.length, 50); i++) {
      const link = links[i];
      const href = link.href;
      if (href.includes("#") || href.includes("login") || href.includes("signup")) {
        continue;
      }
      const text = link.textContent?.trim();
      if (!text || text.length < 10) {
        continue;
      }
      const parent = link.closest("div, article, section, li");
      if (!parent) continue;
      const descriptionEl = parent.querySelector('p, div[class*="desc"]');
      const description = descriptionEl?.textContent?.trim() || "";
      items.push({
        id: `hot100ai-fallback-${Date.now()}-${i}`,
        title: cleanText(text),
        description: cleanText(description),
        url: href,
        thumbnail: "",
        metadata: {
          platform: "hot100ai",
          scrapedAt: (/* @__PURE__ */ new Date()).toISOString(),
          source: "fallback"
        }
      });
    }
    return items;
  }
  function hasPagination() {
    const paginationSelectors = [
      ".pagination",
      ".pager",
      '[class*="pagination"]',
      '[class*="pager"]',
      'a[rel="next"]',
      'button[class*="next"]'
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
  const hot100aiPlatform = {
    platformId: "hot100ai",
    platformName: "Hot100.ai",
    urlPatterns: [
      "*://*.hot100.ai/*",
      "*://hot100.ai/*"
    ],
    scrape: scrapeHot100AI
  };
  if (typeof window !== "undefined") {
    window.__hot100ai_scraper__ = hot100aiPlatform;
    console.log("\u2705 Hot100.ai scraper loaded");
  }
})();
//# sourceMappingURL=scrape.js.map
