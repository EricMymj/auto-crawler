// Content script for platform scraping

"use strict";
(() => {
  async function scrapeExplorePage(task) {
    console.log("\u{1F50D} [TikTok Explore] Scraping explore page for task:", task.id);
    try {
      const category = task.target?.filters?.category || "All";
      const maxScrolls = task.target?.filters?.maxScrolls || 5;
      const maxCreators = task.target?.filters?.maxCreators || 50;
      console.log(`\u{1F4CB} [TikTok Explore] Category: ${category}, Max scrolls: ${maxScrolls}, Max creators: ${maxCreators}`);
      if (category !== "All") {
        await clickCategoryButton(category);
        await sleep(2e3);
      }
      const videos = await loadAndExtractVideos(maxScrolls, maxCreators);
      const uniqueCreators = extractUniqueCreators(videos);
      console.log(`\u2705 [TikTok Explore] Successfully scraped explore page`);
      console.log(`   Videos found: ${videos.length}`);
      console.log(`   Unique creators: ${uniqueCreators.length}`);
      console.log(`   Category: ${category}`);
      return {
        items: videos.map((video) => ({
          id: `tiktok-explore-${video.creatorUsername}-${Date.now()}`,
          title: `${video.creatorUsername} - ${video.description.substring(0, 50)}...`,
          description: video.description,
          url: video.creatorUrl,
          thumbnail: "",
          metadata: {
            platform: "tiktok-explore",
            creatorUsername: video.creatorUsername,
            videoUrl: video.videoUrl,
            views: video.views,
            viewsNumeric: video.viewsNumeric,
            hashtags: video.hashtags,
            category,
            scrapedAt: (/* @__PURE__ */ new Date()).toISOString()
          }
        })),
        pageInfo: {
          currentPage: 1,
          totalPages: 1,
          hasNextPage: false
        },
        summary: {
          category,
          totalVideos: videos.length,
          uniqueCreatorCount: uniqueCreators.length,
          creators: uniqueCreators
        }
      };
    } catch (error) {
      console.error("\u274C [TikTok Explore] Error scraping explore page:", error);
      throw error;
    }
  }
  async function clickCategoryButton(categoryName) {
    console.log(`\u{1F518} [TikTok Explore] Looking for category button: ${categoryName}`);
    const buttons = Array.from(document.querySelectorAll('button, div[role="button"], a[role="button"]'));
    const categoryButton = buttons.find((btn) => {
      const text = btn.textContent?.trim();
      return text === categoryName;
    });
    if (categoryButton) {
      console.log(`\u2705 [TikTok Explore] Found category button, clicking...`);
      categoryButton.click();
      await sleep(2e3);
    } else {
      console.warn(`\u26A0\uFE0F [TikTok Explore] Category button not found: ${categoryName}`);
    }
  }
  async function loadAndExtractVideos(maxScrolls, maxCreators) {
    const allVideos = [];
    const seenCreators = /* @__PURE__ */ new Set();
    let scrollCount = 0;
    let lastHeight = 0;
    console.log(`\u{1F4DC} [TikTok Explore] Starting to load videos (max ${maxScrolls} scrolls)...`);
    while (scrollCount < maxScrolls && seenCreators.size < maxCreators) {
      const videos = extractVideoCards();
      for (const video of videos) {
        if (!seenCreators.has(video.creatorUsername)) {
          allVideos.push(video);
          seenCreators.add(video.creatorUsername);
          if (seenCreators.size >= maxCreators) {
            break;
          }
        }
      }
      const scrollHeight = document.documentElement.scrollHeight;
      window.scrollTo(0, scrollHeight);
      await sleep(1500);
      const newHeight = document.documentElement.scrollHeight;
      if (newHeight === lastHeight) {
        console.log(`\u{1F4DC} [TikTok Explore] Reached bottom of page at scroll ${scrollCount + 1}`);
        break;
      }
      lastHeight = newHeight;
      scrollCount++;
      console.log(`\u{1F4DC} [TikTok Explore] Scroll ${scrollCount}: Found ${seenCreators.size} unique creators`);
    }
    console.log(`\u{1F4DC} [TikTok Explore] Finished loading. Total scrolls: ${scrollCount}, Total creators: ${seenCreators.size}`);
    return allVideos;
  }
  function extractVideoCards() {
    const videos = [];
    const possibleSelectors = [
      '[data-e2e="explore-item"]',
      'div[class*="DivItemContainer"]',
      'a[href*="/video/"]',
      'div[class*="VideoFeed"] div[class*="VideoItem"]'
    ];
    for (const selector of possibleSelectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        console.log(`\u{1F50D} [TikTok Explore] Found ${elements.length} video cards with selector: ${selector}`);
        elements.forEach((el) => {
          try {
            const video = parseVideoCard(el);
            if (video && video.creatorUsername) {
              videos.push(video);
            }
          } catch (error) {
          }
        });
        if (videos.length > 0) {
          break;
        }
      }
    }
    return videos;
  }
  function parseVideoCard(element) {
    const creatorLink = element.querySelector('a[href*="/@"]') || element.querySelector('[class*="Author"]');
    if (!creatorLink) return null;
    const creatorUrl = creatorLink.href;
    const usernameMatch = creatorUrl.match(/\/@([^/]+)/);
    if (!usernameMatch) return null;
    const creatorUsername = "@" + usernameMatch[1];
    const videoLink = element.querySelector('a[href*="/video/"]');
    const videoUrl = videoLink ? videoLink.href : "";
    const descEl = element.querySelector('[class*="Desc"]') || element.querySelector('p[dir="auto"]');
    const description = descEl?.textContent?.trim() || "";
    const hashtagMatches = description.match(/#[\w]+/g) || [];
    const hashtags = hashtagMatches.map((tag) => tag.substring(1));
    const viewsEl = element.querySelector('[class*="View"]') || element.querySelector('span[aria-label*="views" i]');
    let views = "";
    let viewsNumeric = 0;
    if (viewsEl) {
      views = viewsEl.textContent?.trim() || "";
      viewsNumeric = parseViewCount(views);
    }
    return {
      creatorUsername,
      creatorUrl,
      videoUrl,
      description,
      views,
      viewsNumeric,
      hashtags
    };
  }
  function extractUniqueCreators(videos) {
    const creatorsSet = /* @__PURE__ */ new Set();
    videos.forEach((video) => {
      creatorsSet.add(video.creatorUsername);
    });
    return Array.from(creatorsSet).sort();
  }
  function parseViewCount(views) {
    const cleaned = views.trim().toUpperCase();
    const match = cleaned.match(/^([\d.]+)([KMB])?$/);
    if (!match) return 0;
    const num = parseFloat(match[1]);
    const unit = match[2] || "";
    const multipliers = {
      K: 1e3,
      M: 1e6,
      B: 1e9
    };
    const multiplier = multipliers[unit] || 1;
    return Math.floor(num * multiplier);
  }
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  const tiktokExplorePlatform = {
    platformId: "tiktok-explore",
    platformName: "TikTok Explore",
    urlPatterns: [
      "*://*.tiktok.com/explore*",
      "*://tiktok.com/explore*"
    ],
    scrape: scrapeExplorePage
  };
  if (typeof window !== "undefined") {
    window.__tiktok_explore_scraper__ = tiktokExplorePlatform;
    console.log("\u2705 TikTok Explore scraper loaded");
  }
})();
//# sourceMappingURL=explore.js.map
