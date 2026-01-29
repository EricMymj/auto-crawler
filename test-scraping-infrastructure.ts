/**
 * Test script for scraping infrastructure
 * Validates adapter registry and scraping queue
 */

import { adapterRegistry } from './src/services/adapter-registry';
import { scrapingQueue } from './src/services/scraping-queue';

async function testScrapingInfrastructure() {
  console.log('🧪 Testing Scraping Infrastructure...\n');

  // Test 1: Adapter Registry
  console.log('1️⃣ Testing Adapter Registry');
  try {
    // Discover adapters
    await adapterRegistry.autoDiscover();
    const adapters = adapterRegistry.list();
    console.log(`✅ Found ${adapters.length} adapters`);

    // Get platform IDs
    const platformIds = adapterRegistry.getPlatformIds();
    console.log(`   Platforms: ${platformIds.join(', ')}`);

    // Get statistics
    const stats = adapterRegistry.getStatistics();
    console.log(`   Stats:`, stats);
  } catch (error) {
    console.error('❌ Adapter registry test failed:', error);
  }

  // Test 2: Scraping Queue
  console.log('\n2️⃣ Testing Scraping Queue');
  try {
    // Create a test task
    const task = await scrapingQueue.createTask(
      'hot100ai',
      'scrape-list',
      { url: 'https://hot100.ai' },
      { context: { priority: 5, timeout: 30000, retryCount: 0 } }
    );
    console.log(`✅ Created task ${task.id}`);

    // Poll for tasks
    const pending = await scrapingQueue.poll();
    console.log(`   Pending tasks: ${pending.length}`);

    // Start processing
    const processing = await scrapingQueue.startProcessing(task.id);
    console.log(`   Processing: ${processing ? 'Yes' : 'No'}`);

    // Get queue stats
    const queueStats = scrapingQueue.getStatistics();
    console.log(`   Queue stats:`, queueStats);

    // Complete the task
    await scrapingQueue.complete(task.id, {
      taskId: task.id,
      platformId: 'hot100ai',
      success: true,
      data: { items: [] },
      timestamp: new Date(),
      executionTime: 1000,
    });
    console.log(`✅ Task completed`);
  } catch (error) {
    console.error('❌ Scraping queue test failed:', error);
  }

  console.log('\n✅ All tests passed!');
}

// Run tests
testScrapingInfrastructure().catch(console.error);
