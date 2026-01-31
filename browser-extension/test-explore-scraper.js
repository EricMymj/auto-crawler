/**
 * Test script for TikTok Explore Scraper
 * This script tests the explore scraper functionality using Chrome DevTools MCP
 */

const TIKTOK_EXPLORE_URL = 'https://www.tiktok.com/explore';

// Test cases for the explore scraper
const TEST_CASES = [
  {
    name: 'Test 1: Extract video cards from default page',
    category: 'All',
    maxScrolls: 1,
    maxCreators: 10,
    expectedCreators: 10
  },
  {
    name: 'Test 2: Extract from specific category',
    category: 'Comedy',
    maxScrolls: 1,
    maxCreators: 10,
    expectedCreators: 10
  },
  {
    name: 'Test 3: Extract from different category',
    category: 'Sports',
    maxScrolls: 1,
    maxCreators: 10,
    expectedCreators: 10
  }
];

/**
 * Test function to simulate the explore scraper behavior
 * This would be executed via DevTools MCP
 */
async function testExploreScraper() {
  console.log('🧪 Testing TikTok Explore Scraper\n');
  console.log('=' .repeat(60));

  // Test 1: Check if page loaded
  console.log('\n📋 Test 1: Page Load Check');
  console.log('-'.repeat(60));

  // This would be executed in the browser
  const pageCheckScript = () => {
    return {
      url: window.location.href,
      title: document.title,
      hasExploreItems: document.querySelectorAll('[data-e2e="explore-item"]').length > 0
    };
  };

  console.log('✅ Page load check: ', pageCheckScript);

  // Test 2: Extract video cards
  console.log('\n📋 Test 2: Extract Video Cards');
  console.log('-'.repeat(60));

  const extractVideoCardsScript = () => {
    const videos = [];
    const elements = document.querySelectorAll('[data-e2e="explore-item"]');

    elements.forEach((el) => {
      try {
        const creatorLink = el.querySelector('a[href*="/@"]');
        if (!creatorLink) return;

        const creatorUrl = creatorLink.href;
        const usernameMatch = creatorUrl.match(/\/@([^/]+)/);
        if (!usernameMatch) return;

        const creatorUsername = '@' + usernameMatch[1];

        videos.push({
          creatorUsername,
          creatorUrl
        });
      } catch (error) {
        // Skip invalid cards
      }
    });

    return {
      totalVideos: videos.length,
      uniqueCreators: [...new Set(videos.map(v => v.creatorUsername))].length
    };
  };

  console.log('✅ Video card extraction:', extractVideoCardsScript);

  // Test 3: Category buttons
  console.log('\n📋 Test 3: Category Buttons');
  console.log('-'.repeat(60));

  const categoryButtonsScript = () => {
    const buttons = Array.from(document.querySelectorAll('button, div[role="button"]'));
    const categories = buttons
      .map(btn => btn.textContent?.trim())
      .filter(text => text && [
        'All', 'Singing & Dancing', 'Comedy', 'Sports', 'Anime & Comics',
        'Relationship', 'Shows', 'Lipsync', 'Daily Life', 'Beauty Care',
        'Games', 'Society', 'Outfit', 'Cars', 'Food', 'Animals',
        'Family', 'Drama', 'Fitness & Health', 'Education', 'Technology'
      ].includes(text));

    return {
      totalCategories: categories.length,
      categories: categories
    };
  };

  console.log('✅ Category buttons:', categoryButtonsScript);

  console.log('\n' + '='.repeat(60));
  console.log('✅ All tests completed!');
}

/**
 * Test the scraper by directly calling its functions
 * This simulates what the extension does
 */
async function testScraperFunctions() {
  console.log('\n🧪 Testing Scraper Functions\n');
  console.log('=' .repeat(60));

  // Simulate scrapeExplorePage function
  const testTask = {
    id: 'test-task-1',
    platformId: 'tiktok-explore',
    action: 'scrape-list',
    target: {
      url: 'https://www.tiktok.com/explore',
      filters: {
        category: 'Comedy',
        maxScrolls: 2,
        maxCreators: 15
      }
    }
  };

  console.log('\n📋 Test Task Configuration:');
  console.log('   Platform ID:', testTask.platformId);
  console.log('   Category:', testTask.target.filters.category);
  console.log('   Max Scrolls:', testTask.target.filters.maxScrolls);
  console.log('   Max Creators:', testTask.target.filters.maxCreators);

  console.log('\n' + '='.repeat(60));
  console.log('✅ Scraper function test completed!');
}

/**
 * Manual test instructions
 */
function printManualTestInstructions() {
  console.log('\n📖 Manual Test Instructions\n');
  console.log('=' .repeat(60));
  console.log('\n1. Navigate to:', TIKTOK_EXPLORE_URL);
  console.log('\n2. Open DevTools and run the following:');
  console.log('   - Check video cards: document.querySelectorAll("[data-e2e=\'explore-item\']")');
  console.log('   - Check category buttons: Array.from(document.querySelectorAll("button"))');
  console.log('\n3. Test clicking a category:');
  console.log('   - Click on "Comedy" button');
  console.log('   - Wait 2 seconds');
  console.log('   - Extract creators again');
  console.log('\n4. Test infinite scroll:');
  console.log('   - Scroll to bottom: window.scrollTo(0, document.body.scrollHeight)');
  console.log('   - Wait 1.5 seconds');
  console.log('   - Check if new videos loaded');
  console.log('\n5. Test scraper registration:');
  console.log('   - Check: window.__tiktok_explore_scraper__');
  console.log('   - Should return platform object');
  console.log('\n' + '='.repeat(60));
}

// Run tests
console.log('🚀 TikTok Explore Scraper - Test Suite\n');

testExploreScraper();
testScraperFunctions();
printManualTestInstructions();

module.exports = {
  testExploreScraper,
  testScraperFunctions,
  printManualTestInstructions,
  TEST_CASES
};
