// Content script for platform scraping

"use strict";
(() => {
  async function scrapeExploreWithProfiles(task) {
    const startTime = Date.now();
    console.log("\u{1F680} [TikTok Integrated] Starting two-stage scraping workflow");
    console.log("   Task ID:", task.id);
    try {
      const category = task.target?.filters?.category || "All";
      const maxKOLs = task.target?.filters?.maxKOLs || 10;
      const profileScrapeDelay = task.target?.filters?.profileScrapeDelay || 3e3;
      const maxScrolls = task.target?.filters?.maxScrolls || 3;
      console.log(`\u{1F4CB} [TikTok Integrated] Configuration:`);
      console.log(`   Category: ${category}`);
      console.log(`   Max KOLs: ${maxKOLs}`);
      console.log(`   Delay between profiles: ${profileScrapeDelay}ms`);
      console.log(`   Max scrolls: ${maxScrolls}`);
      console.log("\n\u{1F50D} [Stage 1] Discovering creators from explore page...");
      const creators = await discoverCreators(category, maxScrolls, maxKOLs);
      console.log(`\u2705 [Stage 1] Discovered ${creators.length} creators`);
      if (creators.length === 0) {
        throw new Error("No creators discovered from explore page");
      }
      creators.slice(0, 5).forEach((creator, index) => {
        console.log(`   ${index + 1}. ${creator.username} (${creator.videoViews} views)`);
      });
      if (creators.length > 5) {
        console.log(`   ... and ${creators.length - 5} more`);
      }
      console.log("\n\u{1F4CA} [Stage 2] Scraping full profiles...");
      const profiles = [];
      let failedCount = 0;
      for (let i = 0; i < creators.length; i++) {
        const creator = creators[i];
        const progress = `[${i + 1}/${creators.length}]`;
        console.log(`
${progress} Scraping profile: ${creator.username}`);
        try {
          const profileUrl = `https://www.tiktok.com/@${creator.username.replace("@", "")}`;
          console.log(`   \u2192 Navigating to: ${profileUrl}`);
          await sleep(500 + Math.random() * 500);
          window.location.href = profileUrl;
          await sleep(3e3 + Math.random() * 2e3);
          const profile = await extractProfileData();
          profile.discoverSource = {
            category,
            videoViews: creator.videoViews,
            discoveredAt: (/* @__PURE__ */ new Date()).toISOString()
          };
          profiles.push(profile);
          console.log(`   \u2705 Success: ${profile.stats.followers} followers, ${profile.playlists.length} playlists`);
          if (i < creators.length - 1) {
            const delay = profileScrapeDelay + Math.random() * 1e3;
            console.log(`   \u23F8\uFE0F  Waiting ${Math.round(delay)}ms before next profile...`);
            await sleep(delay);
          }
        } catch (error) {
          failedCount++;
          console.error(`   \u274C Failed to scrape ${creator.username}:`, error instanceof Error ? error.message : String(error));
          continue;
        }
      }
      console.log(`
\u2705 [Stage 2] Completed profile scraping`);
      console.log(`   Successful: ${profiles.length}`);
      console.log(`   Failed: ${failedCount}`);
      const processingTime = Date.now() - startTime;
      const totalFollowers = profiles.reduce((sum, p) => sum + (p.stats?.followers || 0), 0);
      const avgEngagementRate = profiles.length > 0 ? profiles.reduce((sum, p) => sum + (p.engagement?.rate || 0), 0) / profiles.length : 0;
      const summary = {
        category,
        creatorsDiscovered: creators.length,
        profilesScraped: profiles.length,
        profilesFailed: failedCount,
        totalFollowers,
        avgEngagementRate: Math.round(avgEngagementRate * 100) / 100,
        processingTime
      };
      console.log("\n\u{1F4CA} [Summary] Scraping Results:");
      console.log(`   Category: ${summary.category}`);
      console.log(`   Creators Discovered: ${summary.creatorsDiscovered}`);
      console.log(`   Profiles Scraped: ${summary.profilesScraped}`);
      console.log(`   Profiles Failed: ${summary.profilesFailed}`);
      console.log(`   Total Followers: ${formatNumber(summary.totalFollowers)}`);
      console.log(`   Avg Engagement Rate: ${summary.avgEngagementRate.toFixed(2)}`);
      console.log(`   Processing Time: ${(summary.processingTime / 1e3).toFixed(1)}s`);
      const items = profiles.map((profile) => ({
        id: `tiktok-${profile.username}-${Date.now()}`,
        title: profile.displayName || profile.username,
        description: profile.bio,
        url: profile.pageUrl,
        thumbnail: profile.avatar,
        metadata: {
          platform: "tiktok",
          username: profile.username,
          displayName: profile.displayName,
          stats: profile.stats,
          engagement: profile.engagement,
          playlists: profile.playlists,
          bioLink: profile.bioLink,
          isVerified: profile.isVerified,
          discoverSource: profile.discoverSource,
          scrapedAt: profile.scrapedAt
        }
      }));
      return {
        items,
        summary
      };
    } catch (error) {
      console.error("\u274C [TikTok Integrated] Error during scraping:", error);
      throw error;
    }
  }
  async function discoverCreators(category, maxScrolls, maxCreators) {
    console.log(`\u{1F50D} [Discover] Category: ${category}, Max scrolls: ${maxScrolls}, Max creators: ${maxCreators}`);
    if (category !== "All") {
      await clickCategoryButton(category);
      await sleep(2e3);
    }
    const allCreators = /* @__PURE__ */ new Map();
    let scrollCount = 0;
    let lastHeight = 0;
    while (scrollCount < maxScrolls && allCreators.size < maxCreators) {
      const videos = extractVideoCards();
      for (const video of videos) {
        if (!allCreators.has(video.creatorUsername)) {
          allCreators.set(video.creatorUsername, {
            username: video.creatorUsername,
            profileUrl: video.creatorUrl,
            category,
            videoViews: video.views
          });
          if (allCreators.size >= maxCreators) {
            break;
          }
        }
      }
      const scrollHeight = document.documentElement.scrollHeight;
      window.scrollTo(0, scrollHeight);
      await sleep(1500);
      const newHeight = document.documentElement.scrollHeight;
      if (newHeight === lastHeight) {
        console.log(`\u{1F4DC} [Discover] Reached bottom at scroll ${scrollCount + 1}`);
        break;
      }
      lastHeight = newHeight;
      scrollCount++;
      console.log(`\u{1F4DC} [Discover] Scroll ${scrollCount}: ${allCreators.size} unique creators`);
    }
    console.log(`\u2705 [Discover] Found ${allCreators.size} creators`);
    return Array.from(allCreators.values());
  }
  async function extractProfileData() {
    const profile = {
      username: "",
      displayName: "",
      bio: "",
      avatar: "",
      bioLink: "",
      isVerified: false,
      stats: {
        following: 0,
        followers: 0,
        likes: 0,
        videoCount: 0
      },
      engagement: {
        rate: 0
      },
      playlists: [],
      pageUrl: window.location.href,
      scrapedAt: (/* @__PURE__ */ new Date()).toISOString()
    };
    await sleep(1e3);
    const usernameEl = document.querySelector("h1");
    profile.username = usernameEl?.textContent?.trim() || "";
    if (!profile.username) {
      throw new Error("Could not extract username from profile");
    }
    const h2Elements = Array.from(document.querySelectorAll("h2"));
    if (h2Elements.length >= 1) {
      profile.displayName = h2Elements[0]?.textContent?.trim() || "";
    }
    if (h2Elements.length >= 2) {
      profile.bio = h2Elements[1]?.textContent?.trim() || "";
    }
    const avatarEl = document.querySelector('img[alt*="Avatar"]') || document.querySelector("img");
    profile.avatar = avatarEl?.getAttribute("src") || "";
    const bioLinkEl = document.querySelector('a[href*="link/v2"]');
    if (bioLinkEl) {
      profile.bioLink = bioLinkEl.textContent?.trim() || bioLinkEl.getAttribute("href") || "";
    }
    const verifiedBadge = document.querySelector('[class*="verified"]') || document.querySelector('[aria-label*="verified" i]');
    profile.isVerified = !!verifiedBadge;
    let statsEl = document.querySelector('h3[aria-level="3"]');
    if (!statsEl) {
      const allH3 = Array.from(document.querySelectorAll("h3"));
      statsEl = allH3.find((h) => h.textContent?.includes("Following")) || null;
    }
    if (statsEl) {
      const statsText = statsEl.textContent || "";
      const followingMatch = statsText.match(/(\d+\.?\d*[KMB]?)\s*Following/i);
      const followersMatch = statsText.match(/(\d+\.?\d*[KMB]?)\s*Followers/i);
      const likesMatch = statsText.match(/(\d+\.?\d*[KMB]?)\s*Likes/i);
      if (followingMatch) profile.stats.following = parseStatValue(followingMatch[1]);
      if (followersMatch) profile.stats.followers = parseStatValue(followersMatch[1]);
      if (likesMatch) profile.stats.likes = parseStatValue(likesMatch[1]);
    }
    if (profile.stats.followers > 0) {
      profile.engagement.rate = profile.stats.likes / profile.stats.followers;
    }
    const playlistLinks = document.querySelectorAll('a[href*="/playlist/"]');
    playlistLinks.forEach((link) => {
      const nameEl = link.querySelector("p");
      const paragraphs = link.querySelectorAll("p");
      const name = nameEl?.textContent?.trim() || "";
      const url = link.getAttribute("href") || "";
      const countText = paragraphs[paragraphs.length - 1]?.textContent?.trim() || "";
      const count = parseInt(countText.replace(/\D/g, "")) || 0;
      if (name && url) {
        profile.playlists.push({ name, url, count });
      }
    });
    const videoItems = document.querySelectorAll('[class*="video-item"], a[href*="/video/"]');
    profile.stats.videoCount = videoItems.length;
    return profile;
  }
  function extractVideoCards() {
    const videos = [];
    const possibleSelectors = [
      '[data-e2e="explore-item"]',
      'div[class*="DivItemContainer"]',
      'a[href*="/video/"]'
    ];
    for (const selector of possibleSelectors) {
      const elements = document.querySelectorAll(selector);
      if (elements.length > 0) {
        elements.forEach((el) => {
          try {
            const creatorLink = el.querySelector('a[href*="/@"]');
            if (!creatorLink) return;
            const creatorUrl = creatorLink.href;
            const usernameMatch = creatorUrl.match(/\/@([^/]+)/);
            if (!usernameMatch) return;
            const creatorUsername = "@" + usernameMatch[1];
            const videoLink = el.querySelector('a[href*="/video/"]');
            const videoUrl = videoLink ? videoLink.href : "";
            const descEl = el.querySelector('[class*="Desc"]');
            const description = descEl?.textContent?.trim() || "";
            videos.push({
              creatorUsername,
              creatorUrl,
              videoUrl,
              description,
              views: "",
              viewsNumeric: 0,
              hashtags: []
            });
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
  async function clickCategoryButton(categoryName) {
    console.log(`\u{1F518} [Category] Looking for: ${categoryName}`);
    const buttons = Array.from(document.querySelectorAll('button, div[role="button"], a[role="button"]'));
    const categoryButton = buttons.find((btn) => {
      const text = btn.textContent?.trim();
      return text === categoryName;
    });
    if (categoryButton) {
      console.log(`\u2705 [Category] Found button, clicking...`);
      categoryButton.click();
      await sleep(2e3);
    } else {
      console.warn(`\u26A0\uFE0F  [Category] Button not found: ${categoryName}`);
    }
  }
  function parseStatValue(value) {
    const cleaned = value.trim().toUpperCase();
    const match = cleaned.match(/^([\d.]+)([KMB])?$/);
    if (!match) {
      console.warn("Unable to parse stat value:", value);
      return 0;
    }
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
  function formatNumber(num) {
    if (num >= 1e9) {
      return (num / 1e9).toFixed(1) + "B";
    } else if (num >= 1e6) {
      return (num / 1e6).toFixed(1) + "M";
    } else if (num >= 1e3) {
      return (num / 1e3).toFixed(1) + "K";
    }
    return num.toString();
  }
  function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
  const tiktokExploreIntegrated = {
    platformId: "tiktok-explore-integrated",
    platformName: "TikTok Explore Integrated",
    urlPatterns: ["*://*.tiktok.com/explore*"],
    scrape: scrapeExploreWithProfiles
  };
  if (typeof window !== "undefined") {
    window.__tiktok_explore_integrated__ = tiktokExploreIntegrated;
    console.log("\u2705 TikTok Explore Integrated scraper loaded");
  }
})();
//# sourceMappingURL=explore-integrated.js.map
