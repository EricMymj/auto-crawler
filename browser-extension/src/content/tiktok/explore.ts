// Content script for TikTok explore page scraping

interface ExploreVideo {
  creatorUsername: string;
  creatorUrl: string;
  videoUrl: string;
  description: string;
  views: string;
  viewsNumeric: number;
  hashtags: string[];
}

interface ExploreCategory {
  name: string;
  videos: ExploreVideo[];
}

interface ExploreResult {
  categories: Map<string, ExploreCategory>;
  uniqueCreators: Set<string>;
  totalVideos: number;
}

/**
 * Scrape the current TikTok explore page
 * Extracts all visible video cards and creator information
 */
async function scrapeExplorePage(task: any): Promise<any> {
  console.log('🔍 [TikTok Explore] Scraping explore page for task:', task.id);

  try {
    const category = task.target?.filters?.category || 'All';
    const maxScrolls = task.target?.filters?.maxScrolls || 5;
    const maxCreators = task.target?.filters?.maxCreators || 50;

    console.log(`📋 [TikTok Explore] Category: ${category}, Max scrolls: ${maxScrolls}, Max creators: ${maxCreators}`);

    // Click on category button if specified
    if (category !== 'All') {
      await clickCategoryButton(category);
      // Wait for content to load
      await sleep(2000);
    }

    // Scroll to load more videos
    const videos = await loadAndExtractVideos(maxScrolls, maxCreators);

    // Extract unique creators
    const uniqueCreators = extractUniqueCreators(videos);

    console.log(`✅ [TikTok Explore] Successfully scraped explore page`);
    console.log(`   Videos found: ${videos.length}`);
    console.log(`   Unique creators: ${uniqueCreators.length}`);
    console.log(`   Category: ${category}`);

    return {
      items: videos.map(video => ({
        id: `tiktok-explore-${video.creatorUsername}-${Date.now()}`,
        title: `${video.creatorUsername} - ${video.description.substring(0, 50)}...`,
        description: video.description,
        url: video.creatorUrl,
        thumbnail: '',
        metadata: {
          platform: 'tiktok-explore',
          creatorUsername: video.creatorUsername,
          videoUrl: video.videoUrl,
          views: video.views,
          viewsNumeric: video.viewsNumeric,
          hashtags: video.hashtags,
          category: category,
          scrapedAt: new Date().toISOString()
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
    console.error('❌ [TikTok Explore] Error scraping explore page:', error);
    throw error;
  }
}

/**
 * Click on a category button to filter content
 */
async function clickCategoryButton(categoryName: string): Promise<void> {
  console.log(`🔘 [TikTok Explore] Looking for category button: ${categoryName}`);

  // Find all category buttons
  const buttons = Array.from(document.querySelectorAll('button, div[role="button"], a[role="button"]'));
  const categoryButton = buttons.find(btn => {
    const text = btn.textContent?.trim();
    return text === categoryName;
  });

  if (categoryButton) {
    console.log(`✅ [TikTok Explore] Found category button, clicking...`);
    (categoryButton as any).click();
    await sleep(2000); // Wait for content to load
  } else {
    console.warn(`⚠️ [TikTok Explore] Category button not found: ${categoryName}`);
  }
}

/**
 * Load videos by scrolling and extract video cards
 */
async function loadAndExtractVideos(maxScrolls: number, maxCreators: number): Promise<ExploreVideo[]> {
  const allVideos: ExploreVideo[] = [];
  const seenCreators = new Set<string>();
  let scrollCount = 0;
  let lastHeight = 0;

  console.log(`📜 [TikTok Explore] Starting to load videos (max ${maxScrolls} scrolls)...`);

  while (scrollCount < maxScrolls && seenCreators.size < maxCreators) {
    // Extract current videos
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

    // Scroll down to load more
    const scrollHeight = document.documentElement.scrollHeight;
    window.scrollTo(0, scrollHeight);
    await sleep(1500); // Wait for content to load

    // Check if we've reached the bottom
    const newHeight = document.documentElement.scrollHeight;
    if (newHeight === lastHeight) {
      console.log(`📜 [TikTok Explore] Reached bottom of page at scroll ${scrollCount + 1}`);
      break;
    }
    lastHeight = newHeight;
    scrollCount++;

    console.log(`📜 [TikTok Explore] Scroll ${scrollCount}: Found ${seenCreators.size} unique creators`);
  }

  console.log(`📜 [TikTok Explore] Finished loading. Total scrolls: ${scrollCount}, Total creators: ${seenCreators.size}`);
  return allVideos;
}

/**
 * Extract video cards from the current page
 */
function extractVideoCards(): ExploreVideo[] {
  const videos: ExploreVideo[] = [];

  // TikTok explore page uses various selectors for video cards
  // Try multiple selectors to find video cards
  const possibleSelectors = [
    '[data-e2e="explore-item"]',
    'div[class*="DivItemContainer"]',
    'a[href*="/video/"]',
    'div[class*="VideoFeed"] div[class*="VideoItem"]'
  ];

  for (const selector of possibleSelectors) {
    const elements = document.querySelectorAll(selector);

    if (elements.length > 0) {
      console.log(`🔍 [TikTok Explore] Found ${elements.length} video cards with selector: ${selector}`);

      elements.forEach(el => {
        try {
          const video = parseVideoCard(el);
          if (video && video.creatorUsername) {
            videos.push(video);
          }
        } catch (error) {
          // Skip invalid cards
        }
      });

      if (videos.length > 0) {
        break; // Use first successful selector
      }
    }
  }

  return videos;
}

/**
 * Parse a single video card element
 */
function parseVideoCard(element: Element): ExploreVideo | null {
  // Find creator link
  const creatorLink = element.querySelector('a[href*="/@"]') ||
                     element.querySelector('[class*="Author"]');
  if (!creatorLink) return null;

  const creatorUrl = (creatorLink as HTMLAnchorElement).href;
  const usernameMatch = creatorUrl.match(/\/@([^/]+)/);
  if (!usernameMatch) return null;

  const creatorUsername = '@' + usernameMatch[1];

  // Find video link
  const videoLink = element.querySelector('a[href*="/video/"]');
  const videoUrl = videoLink ? (videoLink as HTMLAnchorElement).href : '';

  // Extract description/hashtags
  const descEl = element.querySelector('[class*="Desc"]') ||
                element.querySelector('p[dir="auto"]');
  const description = descEl?.textContent?.trim() || '';

  // Extract hashtags from description
  const hashtagMatches = description.match(/#[\w]+/g) || [];
  const hashtags = hashtagMatches.map(tag => tag.substring(1));

  // Extract views
  const viewsEl = element.querySelector('[class*="View"]') ||
                element.querySelector('span[aria-label*="views" i]');
  let views = '';
  let viewsNumeric = 0;

  if (viewsEl) {
    views = viewsEl.textContent?.trim() || '';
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

/**
 * Extract unique creators from video list
 */
function extractUniqueCreators(videos: ExploreVideo[]): string[] {
  const creatorsSet = new Set<string>();

  videos.forEach(video => {
    creatorsSet.add(video.creatorUsername);
  });

  return Array.from(creatorsSet).sort();
}

/**
 * Parse view count string (e.g., "1.2M" -> 1200000)
 */
function parseViewCount(views: string): number {
  const cleaned = views.trim().toUpperCase();
  const match = cleaned.match(/^([\d.]+)([KMB])?$/);

  if (!match) return 0;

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
 * Sleep helper
 */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

// Register globally
const tiktokExplorePlatform = {
  platformId: 'tiktok-explore',
  platformName: 'TikTok Explore',
  urlPatterns: [
    '*://*.tiktok.com/explore*',
    '*://tiktok.com/explore*'
  ],
  scrape: scrapeExplorePage
};

if (typeof window !== 'undefined') {
  (window as any).__tiktok_explore_scraper__ = tiktokExplorePlatform;
  console.log('✅ TikTok Explore scraper loaded');
}
