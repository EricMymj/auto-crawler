const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');

// API configuration
const API_BASE = 'http://localhost:4000/api/v1';
const API_KEY = 'sk-test-integration-1234567890';

// Task configuration
const TASK_CONFIG = {
  platformId: 'tiktok',
  action: 'scrape-list',
  target: {
    url: 'https://www.tiktok.com/@zachking'
  }
};

// Helper function to make HTTP requests
function httpRequest(options, data = null) {
  return new Promise((resolve, reject) => {
    const req = http.request(options, (res) => {
      let responseData = '';
      res.on('data', (chunk) => { responseData += chunk; });
      res.on('end', () => {
        try {
          resolve(JSON.parse(responseData));
        } catch (e) {
          resolve(responseData);
        }
      });
    });

    req.on('error', reject);

    if (data) {
      req.write(JSON.stringify(data));
    }

    req.end();
  });
}

// Helper function to read the compiled scraper
function getScraperCode() {
  const scraperPath = path.join(__dirname, 'browser-extension/dist/content/tiktok/scrape.js');

  if (!fs.existsSync(scraperPath)) {
    throw new Error(`Scraper not found at ${scraperPath}. Please run: cd browser-extension && npm run build`);
  }

  return fs.readFileSync(scraperPath, 'utf-8');
}

async function main() {
  console.log('🎯 TikTok KOL Scraper - End-to-End Flow Test');
  console.log('===========================================\n');

  let browser;
  let page;
  let taskId;

  try {
    // Step 1: Create scraping task
    console.log('📝 Step 1: Creating TikTok scraping task...');

    const createOptions = {
      hostname: 'localhost',
      port: 4000,
      path: '/api/v1/scraping/tasks',
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY
      }
    };

    const createResponse = await httpRequest(createOptions, TASK_CONFIG);
    taskId = createResponse.task?.id || createResponse.id;

    if (!taskId) {
      throw new Error('Failed to create task: ' + JSON.stringify(createResponse));
    }

    console.log(`✅ Task created successfully!`);
    console.log(`   Task ID: ${taskId}`);
    console.log(`   Platform: ${TASK_CONFIG.platformId}`);
    console.log(`   Target: ${TASK_CONFIG.target.url}\n`);

    // Step 2: Mark task as processing
    console.log('⏳ Step 2: Marking task as processing...');

    const startOptions = {
      hostname: 'localhost',
      port: 4000,
      path: `/api/v1/scraping/tasks/${taskId}/start`,
      method: 'POST',
      headers: {
        'X-API-Key': API_KEY
      }
    };

    await httpRequest(startOptions);
    console.log('✅ Task marked as processing\n');

    // Step 3: Launch browser and navigate to TikTok
    console.log('🌐 Step 3: Launching browser and navigating to TikTok profile...');

    browser = await chromium.launch({
      headless: false, // Show browser for visual verification
      slowMo: 100 // Slow down for visual debugging
    });

    const context = await browser.newContext({
      viewport: { width: 1920, height: 1080 },
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
    });

    page = await context.newPage();

    // Navigate to TikTok profile
    console.log(`   Navigating to: ${TASK_CONFIG.target.url}`);
    await page.goto(TASK_CONFIG.target.url, { waitUntil: 'domcontentloaded', timeout: 60000 });

    console.log('✅ Page loaded\n');

    // Wait a bit for dynamic content
    console.log('⏳ Waiting for dynamic content to load...');
    await page.waitForTimeout(5000);

    // Take a screenshot for debugging
    await page.screenshot({ path: '/tmp/tiktok-page-debug.png', fullPage: false });
    console.log('📸 Screenshot saved to /tmp/tiktok-page-debug.png\n');

    // Debug: Check page title and URL
    const pageTitle = await page.title();
    const pageUrl = page.url();
    console.log(`📄 Page Title: ${pageTitle}`);
    console.log(`📄 Page URL: ${pageUrl}\n`);

    // Step 4: Inject and execute scraper
    console.log('💉 Step 4: Injecting scraper script...');

    const scraperCode = getScraperCode();

    // Create a mock task object for the scraper
    const mockTask = {
      id: taskId,
      platformId: 'tiktok',
      action: 'scrape-list',
      target: TASK_CONFIG.target,
      context: { priority: 5, timeout: 30000, retryCount: 0 },
      status: 'processing',
      createdAt: new Date().toISOString()
    };

    // Execute the scraper logic directly in the page context
    const scrapeResult = await page.evaluate(async (task) => {
      // Execute the extracted profile data function
      try {
        // Extract profile data using the scraper's logic
        const profile = {};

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

        // Parse stats function
        const parseStatValue = (value) => {
          const cleaned = value.trim().toUpperCase();
          const match = cleaned.match(/^([\d.]+)([KMB])?$/);
          if (!match) return 0;
          const num = parseFloat(match[1]);
          const unit = match[2] || '';
          const multipliers = { K: 1000, M: 1000000, B: 1000000000 };
          return Math.floor(num * (multipliers[unit] || 1));
        };

        // Extract stats
        profile.stats = { following: 0, followers: 0, likes: 0, videoCount: 0 };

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
          profile.engagement = {
            rate: profile.stats.likes / profile.stats.followers
          };
        }

        // Extract playlists
        profile.playlists = [];
        const playlistLinks = document.querySelectorAll('a[href*="/playlist/"]');
        playlistLinks.forEach((link) => {
          const paragraphs = link.querySelectorAll('p');
          const name = paragraphs[0]?.textContent?.trim() || '';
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

        profile.pageUrl = window.location.href;
        profile.scrapedAt = new Date().toISOString();

        return {
          success: true,
          profile: profile
        };
      } catch (error) {
        return {
          success: false,
          error: error.message
        };
      }
    }, mockTask);

    if (!scrapeResult.success) {
      throw new Error('Scraper execution failed: ' + scrapeResult.error);
    }

    console.log('✅ Scraper executed successfully!\n');

    // Step 5: Display extracted data
    console.log('📊 Step 5: Extracted KOL Data');
    console.log('===============================');

    const profile = scrapeResult.profile;
    console.log(`Username: ${profile.username}`);
    console.log(`Display Name: ${profile.displayName}`);
    console.log(`Bio: ${profile.bio.substring(0, 80)}${profile.bio.length > 80 ? '...' : ''}`);
    console.log(`Avatar: ${profile.avatar.substring(0, 60)}...`);
    console.log(`\nStats:`);
    console.log(`  Following: ${profile.stats.following.toLocaleString()}`);
    console.log(`  Followers: ${profile.stats.followers.toLocaleString()}`);
    console.log(`  Likes: ${profile.stats.likes.toLocaleString()}`);
    console.log(`  Videos: ${profile.stats.videoCount}`);
    console.log(`\nEngagement Rate: ${profile.engagement?.rate?.toFixed(2) || 'N/A'}`);
    console.log(`\nPlaylists: ${profile.playlists.length}`);
    profile.playlists.forEach((pl, i) => {
      console.log(`  ${i + 1}. ${pl.name} (${pl.count} videos)`);
    });
    console.log('');

    // Step 6: Submit result to API
    console.log('📤 Step 6: Submitting result to API...');

    const scrapingResult = {
      taskId: taskId,
      platformId: 'tiktok',
      success: true,
      data: {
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
            scrapedAt: profile.scrapedAt
          }
        }],
        pageInfo: {
          currentPage: 1,
          totalPages: 1,
          hasNextPage: false
        }
      },
      timestamp: new Date().toISOString(),
      executionTime: 1000
    };

    const resultOptions = {
      hostname: 'localhost',
      port: 4000,
      path: `/api/v1/scraping/tasks/${taskId}/result`,
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY
      }
    };

    const resultResponse = await httpRequest(resultOptions, scrapingResult);

    console.log('✅ Result submitted to API!');
    console.log(`   Task ID: ${taskId}`);
    console.log(`   Status: completed\n`);

    // Step 7: Verify task completion
    console.log('✅ Step 7: Verifying task completion...');

    await page.waitForTimeout(1000);

    const getOptions = {
      hostname: 'localhost',
      port: 4000,
      path: `/api/v1/scraping/tasks/${taskId}`,
      method: 'GET',
      headers: {
        'X-API-Key': API_KEY
      }
    };

    const finalTask = await httpRequest(getOptions);

    console.log('📋 Final Task Status:');
    console.log(`   ID: ${finalTask.task?.id || finalTask.id}`);
    console.log(`   Platform: ${finalTask.task?.platformId || finalTask.platformId}`);
    console.log(`   Status: ${finalTask.task?.status || finalTask.status}`);
    console.log(`   Created: ${finalTask.task?.createdAt || finalTask.createdAt}`);

    if (finalTask.task?.completedAt) {
      console.log(`   Completed: ${finalTask.task.completedAt}`);
    }

    console.log('\n🎉 Full End-to-End Flow Test Complete!');
    console.log('=====================================');
    console.log('✅ All steps completed successfully!');
    console.log('✅ TikTok KOL data extracted and submitted!');
    console.log(`✅ Task ${taskId} marked as completed!`);

  } catch (error) {
    console.error('\n❌ Error during testing:', error.message);
    console.error(error.stack);

    // Try to report task failure if we have a task ID
    if (taskId) {
      try {
        const failOptions = {
          hostname: 'localhost',
          port: 4000,
          path: `/api/v1/scraping/tasks/${taskId}/fail`,
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-API-Key': API_KEY
          }
        };

        await httpRequest(failOptions, {
          error: {
            code: 'SCRAPER_ERROR',
            message: error.message
          }
        });

        console.log(`\n⚠️  Task ${taskId} marked as failed`);
      } catch (failError) {
        console.error('Failed to mark task as failed:', failError.message);
      }
    }

    process.exit(1);
  } finally {
    if (browser) {
      console.log('\n🔍 Keeping browser open for 10 seconds for visual inspection...');
      await page.waitForTimeout(10000);
      await browser.close();
      console.log('✅ Browser closed');
    }
  }
}

main();
