/**
 * TikTok KOL (Key Opinion Leader) Profile Scraper
 * Scrapes influencer profile data from TikTok
 */

import { ScrapingTask } from '../../lib/api-client';
import { ScrapingResult, PlatformScript } from '../../lib/platform-registry';

/**
 * TikTok Profile Data Structure
 */
interface TikTokProfile {
  username: string;
  displayName: string;
  bio: string;
  avatar: string;
  bioLink: string;
  isVerified: boolean;
  stats: {
    following: number;
    followers: number;
    likes: number;
    videoCount: number;
  };
  engagement: {
    rate: number;
  };
  playlists: Array<{
    name: string;
    url: string;
    count: number;
  }>;
  pageUrl: string;
  scrapedAt: string;
}

/**
 * Main scraping function for TikTok profiles
 */
export async function scrapeTikTokProfile(task: ScrapingTask): Promise<ScrapingResult> {
  console.log('🔍 Scraping TikTok profile for task:', task.id);

  try {
    const profile = await extractProfileData();

    console.log('✅ Successfully extracted TikTok profile:', profile.username);
    console.log('   Followers:', formatNumber(profile.stats.followers));
    console.log('   Videos:', profile.stats.videoCount);
    console.log('   Playlists:', profile.playlists.length);

    return {
      items: [{
        id: `tiktok-${profile.username}-${Date.now()}`,
        title: profile.displayName || profile.username,
        description: profile.bio,
        url: profile.pageUrl,
        thumbnail: profile.avatar,
        metadata: {
          platform: 'tiktok',
          username: profile.username,
          displayName: profile.displayName,
          stats: profile.stats,
          engagement: profile.engagement,
          playlists: profile.playlists,
          bioLink: profile.bioLink,
          isVerified: profile.isVerified,
          scrapedAt: profile.scrapedAt,
        },
      }],
      pageInfo: {
        currentPage: 1,
        totalPages: 1,
        hasNextPage: false,
      },
    };
  } catch (error) {
    console.error('❌ Error scraping TikTok profile:', error);
    throw error;
  }
}

/**
 * Extract complete profile data from the page
 */
async function extractProfileData(): Promise<TikTokProfile> {
  const profile: TikTokProfile = {
    username: '',
    displayName: '',
    bio: '',
    avatar: '',
    bioLink: '',
    isVerified: false,
    stats: {
      following: 0,
      followers: 0,
      likes: 0,
      videoCount: 0,
    },
    engagement: {
      rate: 0,
    },
    playlists: [],
    pageUrl: window.location.href,
    scrapedAt: new Date().toISOString(),
  };

  // Extract username (h1)
  const usernameEl = document.querySelector('h1');
  profile.username = usernameEl?.textContent?.trim() || '';

  // Extract display name and bio (h2 elements)
  const h2Elements = Array.from(document.querySelectorAll('h2'));
  if (h2Elements.length >= 1) {
    profile.displayName = h2Elements[0]?.textContent?.trim() || '';
  }
  if (h2Elements.length >= 2) {
    profile.bio = h2Elements[1]?.textContent?.trim() || '';
  }

  // Extract avatar image
  const avatarEl = document.querySelector('img[alt*="Avatar"]') || document.querySelector('img');
  profile.avatar = avatarEl?.getAttribute('src') || '';

  // Extract bio link
  const bioLinkEl = document.querySelector('a[href*="link/v2"]');
  if (bioLinkEl) {
    profile.bioLink = bioLinkEl.textContent?.trim() || bioLinkEl.getAttribute('href') || '';
  }

  // Check for verified status
  const verifiedBadge = document.querySelector('[class*="verified"]') ||
                         document.querySelector('[aria-label*="verified" i]');
  profile.isVerified = !!verifiedBadge;

  // Extract stats (following, followers, likes)
  // Try multiple selectors for stats
  let statsEl: Element | null = document.querySelector('h3[aria-level="3"]');

  // Fallback: look for h3 with "Following" in text
  if (!statsEl) {
    const allH3 = Array.from(document.querySelectorAll('h3'));
    statsEl = allH3.find((h) => h.textContent?.includes('Following')) || null;
  }

  if (statsEl) {
    const statsText = statsEl.textContent || '';

    // Parse "166Following84.3MFollowers1.2BLikes" (note: no spaces in current layout)
    const followingMatch = statsText.match(/(\d+\.?\d*[KMB]?)\s*Following/i);
    const followersMatch = statsText.match(/(\d+\.?\d*[KMB]?)\s*Followers/i);
    const likesMatch = statsText.match(/(\d+\.?\d*[KMB]?)\s*Likes/i);

    if (followingMatch) profile.stats.following = parseStatValue(followingMatch[1]);
    if (followersMatch) profile.stats.followers = parseStatValue(followersMatch[1]);
    if (likesMatch) profile.stats.likes = parseStatValue(likesMatch[1]);
  }

  // Calculate engagement rate (likes / followers)
  if (profile.stats.followers > 0) {
    profile.engagement.rate = profile.stats.likes / profile.stats.followers;
  }

  // Extract playlists
  const playlistLinks = document.querySelectorAll('a[href*="/playlist/"]');
  playlistLinks.forEach((link) => {
    const nameEl = link.querySelector('p');
    const paragraphs = link.querySelectorAll('p');
    const name = nameEl?.textContent?.trim() || '';
    const url = link.getAttribute('href') || '';
    const countText = paragraphs[paragraphs.length - 1]?.textContent?.trim() || '';
    const count = parseInt(countText.replace(/\D/g, '')) || 0;

    if (name && url) {
      profile.playlists.push({ name, url, count });
    }
  });

  // Count videos (look for video items in the grid)
  const videoItems = document.querySelectorAll('[class*="video-item"], a[href*="/video/"]');
  profile.stats.videoCount = videoItems.length;

  // Validate we have minimum required data
  if (!profile.username) {
    throw new Error('Could not extract username from TikTok profile');
  }

  return profile;
}

/**
 * Parse stat value with K/M/B suffix notation
 * Examples: "84.3M" -> 84300000, "1.2B" -> 1200000000, "166" -> 166
 */
function parseStatValue(value: string): number {
  const cleaned = value.trim().toUpperCase();

  // Extract number and unit
  const match = cleaned.match(/^([\d.]+)([KMB])?$/);
  if (!match) {
    console.warn('Unable to parse stat value:', value);
    return 0;
  }

  const num = parseFloat(match[1]);
  const unit = match[2] || '';

  const multipliers: Record<string, number> = {
    K: 1000,
    M: 1000000,
    B: 1000000000,
  };

  const multiplier = multipliers[unit] || 1;
  return Math.floor(num * multiplier);
}

/**
 * Format number for display (reverse of parseStatValue)
 */
function formatNumber(num: number): string {
  if (num >= 1000000000) {
    return (num / 1000000000).toFixed(1) + 'B';
  } else if (num >= 1000000) {
    return (num / 1000000).toFixed(1) + 'M';
  } else if (num >= 1000) {
    return (num / 1000).toFixed(1) + 'K';
  }
  return num.toString();
}

/**
 * Platform registration
 * Note: Not using 'export' since this script is injected
 * and registers itself globally on window object
 */
// eslint-disable-next-line @typescript-eslint/no-unused-vars
const tiktokPlatform: PlatformScript = {
  platformId: 'tiktok',
  platformName: 'TikTok',
  urlPatterns: [
    '*://*.tiktok.com/*',
    '*://tiktok.com/*',
  ],
  scrape: scrapeTikTokProfile,
};

// Auto-register on load
if (typeof window !== 'undefined') {
  (window as any).__tiktok_scraper__ = tiktokPlatform;
  console.log('✅ TikTok scraper loaded');
}
