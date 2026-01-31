// Integrated two-stage scraper: Discover KOLs from explore, then scrape full profiles

interface ExploreCreator {
  username: string;
  profileUrl: string;
  category: string;
  videoViews: string;
}

interface ProfileData {
  username: string;
  displayName: string;
  bio: string;
  avatar: string;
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
  bioLink: string;
  isVerified: boolean;
}

interface IntegratedResult {
  items: any[];
  summary: {
    category: string;
    creatorsDiscovered: number;
    profilesScraped: number;
    profilesFailed: number;
    totalFollowers: number;
    avgEngagementRate: number;
    processingTime: number;
  };
}

/**
 * Main function: Discover KOLs from explore page and scrape their full profiles
 */
async function scrapeExploreWithProfiles(task: any): Promise<IntegratedResult> {
  const startTime = Date.now();
  console.log('🚀 [TikTok Integrated] Starting two-stage scraping workflow');
  console.log('   Task ID:', task.id);

  try {
    // Configuration
    const category = task.target?.filters?.category || 'All';
    const maxKOLs = task.target?.filters?.maxKOLs || 10;
    const profileScrapeDelay = task.target?.filters?.profileScrapeDelay || 3000; // 3 seconds default
    const maxScrolls = task.target?.filters?.maxScrolls || 3;

    console.log(`📋 [TikTok Integrated] Configuration:`);
    console.log(`   Category: ${category}`);
    console.log(`   Max KOLs: ${maxKOLs}`);
    console.log(`   Delay between profiles: ${profileScrapeDelay}ms`);
    console.log(`   Max scrolls: ${maxScrolls}`);

    // ============================================================
    // STAGE 1: Discover Creators from Explore Page
    // ============================================================
    console.log('\n🔍 [Stage 1] Discovering creators from explore page...');
    const creators = await discoverCreators(category, maxScrolls, maxKOLs);
    console.log(`✅ [Stage 1] Discovered ${creators.length} creators`);

    if (creators.length === 0) {
      throw new Error('No creators discovered from explore page');
    }

    // Log discovered creators
    creators.slice(0, 5).forEach((creator, index) => {
      console.log(`   ${index + 1}. ${creator.username} (${creator.videoViews} views)`);
    });
    if (creators.length > 5) {
      console.log(`   ... and ${creators.length - 5} more`);
    }

    // ============================================================
    // STAGE 2: Scrape Full Profiles for Each Creator
    // ============================================================
    console.log('\n📊 [Stage 2] Scraping full profiles...');
    const profiles: any[] = [];
    let failedCount = 0;

    for (let i = 0; i < creators.length; i++) {
      const creator = creators[i];
      const progress = `[${i + 1}/${creators.length}]`;

      console.log(`\n${progress} Scraping profile: ${creator.username}`);

      try {
        // Navigate to profile
        const profileUrl = `https://www.tiktok.com/@${creator.username.replace('@', '')}`;
        console.log(`   → Navigating to: ${profileUrl}`);

        // Add random delay to navigate (human-like behavior)
        await sleep(500 + Math.random() * 500); // 500-1000ms random delay
        window.location.href = profileUrl;

        // Wait for page to load
        await sleep(3000 + Math.random() * 2000); // 3-5 seconds

        // Scrape profile data
        const profile = await extractProfileData();

        // Add explore metadata
        profile.discoverSource = {
          category: category,
          videoViews: creator.videoViews,
          discoveredAt: new Date().toISOString()
        };

        profiles.push(profile);
        console.log(`   ✅ Success: ${profile.stats.followers} followers, ${profile.playlists.length} playlists`);

        // Delay before next profile (to avoid bot detection)
        if (i < creators.length - 1) {
          const delay = profileScrapeDelay + (Math.random() * 1000); // Add random jitter
          console.log(`   ⏸️  Waiting ${Math.round(delay)}ms before next profile...`);
          await sleep(delay);
        }

      } catch (error) {
        failedCount++;
        console.error(`   ❌ Failed to scrape ${creator.username}:`, error instanceof Error ? error.message : String(error));

        // Continue with next creator
        continue;
      }
    }

    console.log(`\n✅ [Stage 2] Completed profile scraping`);
    console.log(`   Successful: ${profiles.length}`);
    console.log(`   Failed: ${failedCount}`);

    // ============================================================
    // Calculate Summary Statistics
    // ============================================================
    const processingTime = Date.now() - startTime;
    const totalFollowers = profiles.reduce((sum, p) => sum + (p.stats?.followers || 0), 0);
    const avgEngagementRate = profiles.length > 0
      ? profiles.reduce((sum, p) => sum + (p.engagement?.rate || 0), 0) / profiles.length
      : 0;

    const summary = {
      category,
      creatorsDiscovered: creators.length,
      profilesScraped: profiles.length,
      profilesFailed: failedCount,
      totalFollowers,
      avgEngagementRate: Math.round(avgEngagementRate * 100) / 100,
      processingTime
    };

    console.log('\n📊 [Summary] Scraping Results:');
    console.log(`   Category: ${summary.category}`);
    console.log(`   Creators Discovered: ${summary.creatorsDiscovered}`);
    console.log(`   Profiles Scraped: ${summary.profilesScraped}`);
    console.log(`   Profiles Failed: ${summary.profilesFailed}`);
    console.log(`   Total Followers: ${formatNumber(summary.totalFollowers)}`);
    console.log(`   Avg Engagement Rate: ${summary.avgEngagementRate.toFixed(2)}`);
    console.log(`   Processing Time: ${(summary.processingTime / 1000).toFixed(1)}s`);

    // Format items for API response
    const items = profiles.map(profile => ({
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
        discoverSource: profile.discoverSource,
        scrapedAt: profile.scrapedAt
      }
    }));

    return {
      items,
      summary
    };

  } catch (error) {
    console.error('❌ [TikTok Integrated] Error during scraping:', error);
    throw error;
  }
}

/**
 * Stage 1: Discover creators from explore page
 */
async function discoverCreators(category: string, maxScrolls: number, maxCreators: number): Promise<ExploreCreator[]> {
  console.log(`🔍 [Discover] Category: ${category}, Max scrolls: ${maxScrolls}, Max creators: ${maxCreators}`);

  // Click category button if not "All"
  if (category !== 'All') {
    await clickCategoryButton(category);
    await sleep(2000);
  }

  const allCreators = new Map<string, ExploreCreator>();
  let scrollCount = 0;
  let lastHeight = 0;

  while (scrollCount < maxScrolls && allCreators.size < maxCreators) {
    // Extract video cards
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

    // Scroll to load more
    const scrollHeight = document.documentElement.scrollHeight;
    window.scrollTo(0, scrollHeight);
    await sleep(1500);

    // Check if reached bottom
    const newHeight = document.documentElement.scrollHeight;
    if (newHeight === lastHeight) {
      console.log(`📜 [Discover] Reached bottom at scroll ${scrollCount + 1}`);
      break;
    }
    lastHeight = newHeight;
    scrollCount++;

    console.log(`📜 [Discover] Scroll ${scrollCount}: ${allCreators.size} unique creators`);
  }

  console.log(`✅ [Discover] Found ${allCreators.size} creators`);
  return Array.from(allCreators.values());
}

/**
 * Stage 2: Extract complete profile data
 */
async function extractProfileData(): Promise<ProfileData & { pageUrl: string; scrapedAt: string; discoverSource?: any }> {
  const profile: any = {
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
      videoCount: 0
    },
    engagement: {
      rate: 0
    },
    playlists: [],
    pageUrl: window.location.href,
    scrapedAt: new Date().toISOString()
  };

  // Wait for content to load
  await sleep(1000);

  // Extract username
  const usernameEl = document.querySelector('h1');
  profile.username = usernameEl?.textContent?.trim() || '';

  if (!profile.username) {
    throw new Error('Could not extract username from profile');
  }

  // Extract display name and bio
  const h2Elements = Array.from(document.querySelectorAll('h2'));
  if (h2Elements.length >= 1) {
    profile.displayName = h2Elements[0]?.textContent?.trim() || '';
  }
  if (h2Elements.length >= 2) {
    profile.bio = h2Elements[1]?.textContent?.trim() || '';
  }

  // Extract avatar
  const avatarEl = document.querySelector('img[alt*="Avatar"]') || document.querySelector('img');
  profile.avatar = avatarEl?.getAttribute('src') || '';

  // Extract bio link
  const bioLinkEl = document.querySelector('a[href*="link/v2"]');
  if (bioLinkEl) {
    profile.bioLink = bioLinkEl.textContent?.trim() || bioLinkEl.getAttribute('href') || '';
  }

  // Extract verified status
  const verifiedBadge = document.querySelector('[class*="verified"]') || document.querySelector('[aria-label*="verified" i]');
  profile.isVerified = !!verifiedBadge;

  // Extract stats
  let statsEl = document.querySelector('h3[aria-level="3"]');
  if (!statsEl) {
    const allH3 = Array.from(document.querySelectorAll('h3'));
    statsEl = allH3.find((h) => h.textContent?.includes('Following')) || null;
  }

  if (statsEl) {
    const statsText = statsEl.textContent || '';
    const followingMatch = statsText.match(/(\d+\.?\d*[KMB]?)\s*Following/i);
    const followersMatch = statsText.match(/(\d+\.?\d*[KMB]?)\s*Followers/i);
    const likesMatch = statsText.match(/(\d+\.?\d*[KMB]?)\s*Likes/i);

    if (followingMatch) profile.stats.following = parseStatValue(followingMatch[1]);
    if (followersMatch) profile.stats.followers = parseStatValue(followersMatch[1]);
    if (likesMatch) profile.stats.likes = parseStatValue(likesMatch[1]);
  }

  // Calculate engagement rate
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

  // Count videos
  const videoItems = document.querySelectorAll('[class*="video-item"], a[href*="/video/"]');
  profile.stats.videoCount = videoItems.length;

  return profile;
}

/**
 * Helper: Extract video cards from explore page
 */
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
      elements.forEach(el => {
        try {
          const creatorLink = el.querySelector('a[href*="/@"]');
          if (!creatorLink) return;

          const creatorUrl = creatorLink.href;
          const usernameMatch = creatorUrl.match(/\/@([^/]+)/);
          if (!usernameMatch) return;

          const creatorUsername = '@' + usernameMatch[1];

          const videoLink = el.querySelector('a[href*="/video/"]');
          const videoUrl = videoLink ? videoLink.href : '';

          const descEl = el.querySelector('[class*="Desc"]');
          const description = descEl?.textContent?.trim() || '';

          videos.push({
            creatorUsername,
            creatorUrl,
            videoUrl,
            description,
            views: '',
            viewsNumeric: 0,
            hashtags: []
          });
        } catch (error) {
          // Skip invalid cards
        }
      });

      if (videos.length > 0) {
        break;
      }
    }
  }

  return videos;
}

/**
 * Helper: Click category button
 */
async function clickCategoryButton(categoryName: string) {
  console.log(`🔘 [Category] Looking for: ${categoryName}`);
  const buttons = Array.from(document.querySelectorAll('button, div[role="button"], a[role="button"]'));
  const categoryButton = buttons.find(btn => {
    const text = btn.textContent?.trim();
    return text === categoryName;
  });

  if (categoryButton) {
    console.log(`✅ [Category] Found button, clicking...`);
    categoryButton.click();
    await sleep(2000);
  } else {
    console.warn(`⚠️  [Category] Button not found: ${categoryName}`);
  }
}

/**
 * Helper: Parse stat value (e.g., "1.2M" → 1200000)
 */
function parseStatValue(value: string): number {
  const cleaned = value.trim().toUpperCase();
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
    B: 1000000000
  };

  const multiplier = multipliers[unit] || 1;
  return Math.floor(num * multiplier);
}

/**
 * Helper: Format number (e.g., 1200000 → "1.2M")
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
 * Helper: Sleep/delay function
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Register globally
const tiktokExploreIntegrated = {
  platformId: 'tiktok-explore-integrated',
  platformName: 'TikTok Explore Integrated',
  urlPatterns: ['*://*.tiktok.com/explore*'],
  scrape: scrapeExploreWithProfiles
};

if (typeof window !== 'undefined') {
  (window as any).__tiktok_explore_integrated__ = tiktokExploreIntegrated;
  console.log('✅ TikTok Explore Integrated scraper loaded');
}
