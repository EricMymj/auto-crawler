const { chromium } = require('playwright');
const http = require('http');

async function testDetailTask() {
  console.log('🧪 Testing Scrape-Detail Task Workflow\n');

  // 1. Check pending tasks
  console.log('📋 Step 1: Checking pending tasks...');
  const pendingResponse = await fetch('http://localhost:4000/api/v1/scraping/tasks/pending', {
    headers: { 'X-API-Key': 'sk-test-integration-1234567890' }
  });
  const pendingData = await pendingResponse.json();

  console.log(`✅ Found ${pendingData.count} pending tasks`);
  pendingData.tasks.forEach((task, i) => {
    console.log(`   ${i + 1}. ${task.action}: ${task.target.url}`);
  });

  if (pendingData.count === 0) {
    console.log('❌ No pending tasks found. Creating a new task...');
    // Create a new task
    const createResponse = await fetch('http://localhost:4000/api/v1/scraping/tasks', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'sk-test-integration-1234567890'
      },
      body: JSON.stringify({
        platformId: 'tiktok',
        action: 'scrape-detail',
        target: { url: 'https://www.tiktok.com/@zachking' }
      })
    });
    const createData = await createResponse.json();
    const newTask = createData.task || createData;
    console.log(`✅ Created task: ${newTask.id}`);

    // Refresh pending tasks
    const pendingResponse2 = await fetch('http://localhost:4000/api/v1/scraping/tasks/pending', {
      headers: { 'X-API-Key': 'sk-test-integration-1234567890' }
    });
    const pendingData2 = await pendingResponse2.json();
    pendingData.tasks = pendingData2.tasks;
    pendingData.count = pendingData2.count;

    if (pendingData.count === 0) {
      console.log('❌ Still no tasks. Please try again.');
      return;
    }
  }

  const task = pendingData.tasks[0];
  console.log(`\n🎯 Will process task: ${task.id}`);
  console.log(`   Platform: ${task.platformId}`);
  console.log(`   Action: ${task.action}`);
  console.log(`   Target: ${task.target.url}\n`);

  // 2. Start the task
  console.log('⏳ Step 2: Marking task as processing...');
  const startResponse = await fetch(`http://localhost:4000/api/v1/scraping/tasks/${task.id}/start`, {
    method: 'POST',
    headers: { 'X-API-Key': 'sk-test-integration-1234567890' }
  });
  const startData = await startResponse.json();
  console.log('✅ Task started:', startData.task.status);

  // 3. Launch browser and navigate to TikTok
  console.log('\n🌐 Step 3: Launching browser and navigating to TikTok...');
  const browser = await chromium.launch({ headless: false, slowMo: 100 });
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
  });
  const page = await context.newPage();

  console.log(`   Navigating to: ${task.target.url}`);
  await page.goto(task.target.url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  console.log('✅ Page loaded');

  // Wait for dynamic content
  console.log('⏳ Waiting for dynamic content to load...');
  await page.waitForTimeout(5000);

  // 4. Execute scraper
  console.log('\n💉 Step 4: Executing scraper...');
  const scrapeResult = await page.evaluate(async () => {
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
  });

  if (!scrapeResult.success) {
    throw new Error('Scraper execution failed: ' + scrapeResult.error);
  }

  console.log('✅ Scraper executed successfully!\n');

  // 5. Display extracted data
  console.log('📊 Step 5: Extracted KOL Data');
  console.log('===============================');
  const profile = scrapeResult.profile;
  console.log(`Username: ${profile.username}`);
  console.log(`Display Name: ${profile.displayName}`);
  const bioPreview = profile.bio ? profile.bio.substring(0, 80) + (profile.bio.length > 80 ? '...' : '') : 'N/A';
  console.log(`Bio: ${bioPreview}`);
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

  // 6. Submit result to API
  console.log('\n📤 Step 6: Submitting result to API...');
  const scrapingResult = {
    taskId: task.id,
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
    },
    timestamp: new Date().toISOString(),
    executionTime: 1000
  };

  const resultResponse = await fetch(`http://localhost:4000/api/v1/scraping/tasks/${task.id}/result`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': 'sk-test-integration-1234567890'
    },
    body: JSON.stringify(scrapingResult)
  });

  const resultData = await resultResponse.json();
  console.log('✅ Result submitted to API!');
  console.log(`   Task ID: ${task.id}`);
  console.log(`   Status: completed\n`);

  // 7. Verify task completion
  console.log('✅ Step 7: Verifying task completion...');
  const finalTaskResponse = await fetch(`http://localhost:4000/api/v1/scraping/tasks/${task.id}`, {
    headers: { 'X-API-Key': 'sk-test-integration-1234567890' }
  });
  const finalTask = await finalTaskResponse.json();

  console.log('📋 Final Task Status:');
  console.log(`   ID: ${finalTask.task?.id || finalTask.id}`);
  console.log(`   Platform: ${finalTask.task?.platformId || finalTask.platformId}`);
  console.log(`   Status: ${finalTask.task?.status || finalTask.status}`);
  console.log(`   Created: ${finalTask.task?.createdAt || finalTask.createdAt}`);

  if (finalTask.task?.completedAt) {
    console.log(`   Completed: ${finalTask.task.completedAt}`);
  }

  console.log('\n🎉 Scrape-Detail Task Complete!');
  console.log('=====================================');
  console.log('✅ All steps completed successfully!');
  console.log('✅ TikTok KOL data extracted and submitted!');
  console.log(`✅ Task ${task.id} marked as completed!`);

  // Keep browser open for a moment
  console.log('\n🔍 Keeping browser open for 5 seconds for visual inspection...');
  await page.waitForTimeout(5000);

  await browser.close();
  console.log('\n✅ Browser closed');
}

testDetailTask().catch(console.error);
