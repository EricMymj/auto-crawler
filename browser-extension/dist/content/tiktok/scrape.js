// Content script for platform scraping

"use strict";
(() => {
  async function scrapeTikTokProfile(task) {
    console.log("\u{1F50D} Scraping TikTok profile for task:", task.id);
    try {
      const profile = await extractProfileData();
      console.log("\u2705 Successfully extracted TikTok profile:", profile.username);
      console.log("   Followers:", formatNumber(profile.stats.followers));
      console.log("   Videos:", profile.stats.videoCount);
      console.log("   Playlists:", profile.playlists.length);
      return {
        items: [{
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
            scrapedAt: profile.scrapedAt
          }
        }],
        pageInfo: {
          currentPage: 1,
          totalPages: 1,
          hasNextPage: false
        }
      };
    } catch (error) {
      console.error("\u274C Error scraping TikTok profile:", error);
      throw error;
    }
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
    const usernameEl = document.querySelector("h1");
    profile.username = usernameEl?.textContent?.trim() || "";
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
    if (!profile.username) {
      throw new Error("Could not extract username from TikTok profile");
    }
    return profile;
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
  const tiktokPlatform = {
    platformId: "tiktok",
    platformName: "TikTok",
    urlPatterns: [
      "*://*.tiktok.com/*",
      "*://tiktok.com/*"
    ],
    scrape: scrapeTikTokProfile
  };
  if (typeof window !== "undefined") {
    window.__tiktok_scraper__ = tiktokPlatform;
    console.log("\u2705 TikTok scraper loaded");
  }
})();
//# sourceMappingURL=scrape.js.map
