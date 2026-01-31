const { chromium } = require('playwright');

async function testAdminPage() {
  console.log('🔍 Testing Admin Page with Playwright\n');

  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  // Enable console logging from the page
  page.on('console', msg => {
    const type = msg.type();
    const text = msg.text();
    if (type === 'error' || text.includes('Error') || text.includes('Failed')) {
      console.log(`❌ Browser Console [${type}]:`, text);
    } else {
      console.log(`✅ Browser Console [${type}]:`, text);
    }
  });

  // Listen for page errors
  page.on('pageerror', error => {
    console.error('❌ Page Error:', error.message);
  });

  // Listen for request failures
  page.on('requestfailed', request => {
    console.error('❌ Request Failed:', request.url(), request.failure().errorText);
  });

  try {
    console.log('📄 Loading admin page...');
    await page.goto('http://localhost:4000/admin.html', { waitUntil: 'networkidle', timeout: 10000 });

    console.log('✅ Page loaded successfully\n');

    // Wait for page to be fully loaded
    await page.waitForTimeout(3000);

    // Check page title
    const title = await page.title();
    console.log(`📋 Page Title: ${title}\n`);

    // Take screenshot
    await page.screenshot({ path: '/tmp/admin-page-screenshot.png', fullPage: true });
    console.log('📸 Screenshot saved: /tmp/admin-page-screenshot.png\n');

    // Check if platforms loaded
    console.log('🔍 Checking platforms...');
    const platformCount = await page.evaluate(() => {
      const platforms = document.querySelectorAll('.platform-card');
      return platforms.length;
    });
    console.log(`✅ Found ${platformCount} platform cards\n`);

    // Check stats
    console.log('📊 Checking statistics...');
    const stats = await page.evaluate(() => {
      return {
        platforms: document.getElementById('stat-platforms')?.textContent,
        pending: document.getElementById('stat-pending')?.textContent,
        completed: document.getElementById('stat-completed')?.textContent,
        results: document.getElementById('stat-results')?.textContent
      };
    });
    console.log('Stats:', stats);
    console.log('');

    // Check tasks
    console.log('📋 Checking tasks...');
    const tasksContent = await page.evaluate(() => {
      return document.querySelector('#tasks-list')?.textContent;
    });
    console.log('Tasks content:', tasksContent?.substring(0, 100));
    console.log('');

    // Test tab switching
    console.log('🔄 Testing tab switching...');
    await page.click('button[data-tab="tasks"]');
    await page.waitForTimeout(500);
    console.log('✅ Switched to Tasks tab');

    await page.click('button[data-tab="results"]');
    await page.waitForTimeout(500);
    console.log('✅ Switched to Results tab');

    await page.click('button[data-tab="platforms"]');
    await page.waitForTimeout(500);
    console.log('✅ Switched to Platforms tab\n');

    // Test create task form
    console.log('📝 Testing task creation form...');
    const formValues = await page.evaluate(() => {
      const platform = document.getElementById('task-platform');
      const action = document.getElementById('task-action');
      return {
        platformOptions: platform?.options?.length || 0,
        actionOptions: action?.options?.length || 0
      };
    });
    console.log('Form:', formValues);
    console.log('');

    // Check for any error messages
    const errors = await page.evaluate(() => {
      const errorElements = document.querySelectorAll('.error');
      return Array.from(errorElements).map(el => el.textContent);
    });

    if (errors.length > 0) {
      console.error('❌ Found errors on page:');
      errors.forEach(err => console.error('  -', err));
    } else {
      console.log('✅ No error messages found\n');
    }

    // Test refresh buttons
    console.log('🔄 Testing refresh buttons...');
    await page.click('.refresh-btn');
    await page.waitForTimeout(1000);
    console.log('✅ Refresh button clicked\n');

    console.log('🎉 Admin page test completed!');
    console.log('📸 Full page screenshot saved to: /tmp/admin-page-screenshot.png');
    console.log('');
    console.log('Keeping browser open for 10 seconds for manual inspection...');
    await page.waitForTimeout(10000);

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error(error.stack);
  } finally {
    await browser.close();
    console.log('\n✅ Browser closed');
  }
}

testAdminPage().catch(console.error);
