const { chromium } = require('playwright');

async function testTaskCreation() {
  console.log('🧪 Testing Task Creation in Admin Page\n');

  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  // Log console messages
  page.on('console', msg => {
    const text = msg.text();
    if (text.includes('✅') || text.includes('Task created') || text.includes('Error')) {
      console.log(`📝 ${text}`);
    }
  });

  try {
    console.log('📄 Loading admin page...');
    await page.goto('http://localhost:4000/admin.html', { waitUntil: 'networkidle', timeout: 10000 });
    await page.waitForTimeout(2000);

    console.log('✅ Page loaded\n');

    // Fill in the task creation form
    console.log('📝 Filling task creation form...');

    // Select platform
    await page.selectOption('#task-platform', 'tiktok');
    console.log('✅ Selected platform: TikTok');

    // Select action
    await page.selectOption('#task-action', 'scrape-list');
    console.log('✅ Selected action: scrape-list');

    // Enter URL
    await page.fill('#task-url', 'https://www.tiktok.com/@testuser');
    console.log('✅ Entered URL: https://www.tiktok.com/@testuser');

    // Click create button
    console.log('\n🎯 Clicking Create Task button...');
    await page.click('button[onclick="createTask()"]');

    // Wait for response
    await page.waitForTimeout(2000);

    // Check for alert
    page.on('dialog', async dialog => {
      console.log(`📢 Dialog: ${dialog.message()}`);
      await dialog.accept();
    });

    // Refresh tasks tab to see if task was created
    await page.click('button[data-tab="tasks"]');
    await page.waitForTimeout(1000);

    const tasksContent = await page.evaluate(() => {
      const content = document.querySelector('#tasks-list')?.textContent;
      return content?.includes('No pending tasks') ? 'empty' : 'has-tasks';
    });

    console.log(`\n📋 Tasks status: ${tasksContent}`);

    // Take screenshot
    await page.screenshot({ path: '/tmp/admin-task-created.png' });
    console.log('\n📸 Screenshot saved: /tmp/admin-task-created.png');

    console.log('\n✅ Task creation test completed!');
    console.log('Keeping browser open for 5 seconds...');
    await page.waitForTimeout(5000);

  } catch (error) {
    console.error('❌ Test failed:', error.message);
  } finally {
    await browser.close();
    console.log('\n✅ Browser closed');
  }
}

testTaskCreation().catch(console.error);
