const { chromium } = require('playwright');

async function testResultsDisplay() {
  console.log('🧪 Testing Results Display in Admin Page\n');

  const browser = await chromium.launch({ headless: false });
  const page = await browser.newPage();

  try {
    console.log('📄 Loading admin page...');
    await page.goto('http://localhost:4000/admin.html', { waitUntil: 'networkidle', timeout: 10000 });
    await page.waitForTimeout(2000);

    // Check stats
    console.log('📊 Checking stats...');
    const stats = await page.evaluate(() => {
      return {
        platforms: document.getElementById('stat-platforms')?.textContent,
        completed: document.getElementById('stat-completed')?.textContent,
        results: document.getElementById('stat-results')?.textContent
      };
    });
    console.log('Stats:', stats);
    console.log('');

    // Switch to results tab
    console.log('🔄 Switching to Results tab...');
    await page.click('button[data-tab="results"]');
    await page.waitForTimeout(1000);

    // Check results display
    console.log('📊 Checking results display...');
    const resultsInfo = await page.evaluate(() => {
      const resultCards = document.querySelectorAll('.result-card');
      return {
        resultCards: resultCards.length,
        firstCard: resultCards[0]?.querySelector('.result-title')?.textContent,
        hasRawData: resultCards[0]?.querySelector('.result-data') !== null
      };
    });
    console.log('Results:', resultsInfo);
    console.log('');

    // Click "View Raw Data" button
    if (resultsInfo.resultCards > 0) {
      console.log('🔍 Testing raw data expansion...');
      await page.click('button[onclick^="toggleResultData"]');
      await page.waitForTimeout(500);

      const isExpanded = await page.evaluate(() => {
        const dataDiv = document.querySelector('.result-data');
        return dataDiv && dataDiv.style.display !== 'none';
      });
      console.log(`Raw data expanded: ${isExpanded}`);
    }

    // Test export functionality
    console.log('\n📥 Testing export functionality...');
    const [download] = await Promise.all([
      page.waitForEvent('download'),
      page.click('button[onclick="exportResults()"]')
    ]);
    console.log(`✅ Export downloaded: ${download.suggestedFilename()}`);

    // Take final screenshot
    await page.screenshot({ path: '/tmp/admin-results-test.png', fullPage: true });
    console.log('\n📸 Screenshot saved: /tmp/admin-results-test.png');

    console.log('\n✅ Results display test completed!');
    console.log('Keeping browser open for 5 seconds...');
    await page.waitForTimeout(5000);

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    console.error(error.stack);
  } finally {
    await browser.close();
    console.log('\n✅ Browser closed');
  }
}

testResultsDisplay().catch(console.error);
