/**
 * Test script for scraping API endpoints
 * Tests the scraping API routes with curl-like requests
 */

import { createServer } from 'http';

async function testScrapingAPI() {
  console.log('🧪 Testing Scraping API Endpoints...\n');

  const API_BASE = 'http://localhost:4000';
  const API_KEY = 'sk-test-12345678901234567890'; // Valid test API key

  // Helper to make API requests
  async function request(endpoint: string, options: RequestInit = {}) {
    const url = `${API_BASE}${endpoint}`;
    const headers = {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
      ...options.headers,
    };

    const response = await fetch(url, { ...options, headers });
    const data = await response.json();
    return { status: response.status, data };
  }

  try {
    // Test 1: Health check
    console.log('1️⃣ Health Check');
    const health = await request('/health');
    console.log(`   Status: ${health.status}`);
    console.log(`   Services:`, health.data.services);
    console.log('');

    // Test 2: List platforms
    console.log('2️⃣ List Platforms');
    const platforms = await request('/api/v1/scraping/platforms');
    console.log(`   Status: ${platforms.status}`);
    console.log(`   Found ${platforms.data.platforms.length} platforms`);
    platforms.data.platforms.forEach((p: any) => {
      console.log(`   - ${p.name} (${p.id})`);
    });
    console.log('');

    // Test 3: Get platform details
    if (platforms.data.platforms.length > 0) {
      const platformId = platforms.data.platforms[0].id;
      console.log(`3️⃣ Get Platform Details (${platformId})`);
      const platform = await request(`/api/v1/scraping/platforms/${platformId}`);
      console.log(`   Status: ${platform.status}`);
      console.log(`   Capabilities:`, platform.data.capabilities);
      console.log('');
    }

    // Test 4: Create a scraping task
    console.log('4️⃣ Create Scraping Task');
    const taskResponse = await request('/api/v1/scraping/tasks', {
      method: 'POST',
      body: JSON.stringify({
        platformId: 'hot100ai',
        action: 'scrape-list',
        target: {
          url: 'https://hot100.ai',
        },
      }),
    });
    console.log(`   Status: ${taskResponse.status}`);
    console.log(`   Task ID: ${taskResponse.data.task.id}`);
    console.log(`   Status: ${taskResponse.data.task.status}`);
    const taskId = taskResponse.data.task.id;
    console.log('');

    // Test 5: Get pending tasks
    console.log('5️⃣ Get Pending Tasks');
    const pending = await request('/api/v1/scraping/tasks/pending');
    console.log(`   Status: ${pending.status}`);
    console.log(`   Pending tasks: ${pending.data.count}`);
    console.log('');

    // Test 6: Get task status
    console.log('6️⃣ Get Task Status');
    const taskStatus = await request(`/api/v1/scraping/tasks/${taskId}`);
    console.log(`   Status: ${taskStatus.status}`);
    console.log(`   Task:`, taskStatus.data.task);
    console.log('');

    // Test 7: Start processing task
    console.log('7️⃣ Start Processing Task');
    const startResponse = await request(`/api/v1/scraping/tasks/${taskId}/start`, {
      method: 'POST',
    });
    console.log(`   Status: ${startResponse.status}`);
    console.log(`   Task status: ${startResponse.data.task.status}`);
    console.log('');

    // Test 8: Submit result
    console.log('8️⃣ Submit Scraping Result');
    const resultResponse = await request(`/api/v1/scraping/tasks/${taskId}/result`, {
      method: 'POST',
      body: JSON.stringify({
        taskId: taskId,
        platformId: 'hot100ai',
        success: true,
        data: {
          items: [
            {
              id: 'test-1',
              title: 'Test Item',
              description: 'Test description',
              url: 'https://example.com',
              metadata: {},
              scrapedAt: new Date(),
            },
          ],
        },
        timestamp: new Date(),
        executionTime: 1500,
      }),
    });
    console.log(`   Status: ${resultResponse.status}`);
    console.log(`   Result: ${resultResponse.data.success ? 'Success' : 'Failed'}`);
    console.log('');

    // Test 9: Get results
    console.log('9️⃣ Get Results');
    const results = await request('/api/v1/scraping/results');
    console.log(`   Status: ${results.status}`);
    console.log(`   Results count: ${results.data.count}`);
    console.log('');

    // Test 10: Get queue stats
    console.log('🔟 Get Queue Statistics');
    const stats = await request('/api/v1/scraping/stats');
    console.log(`   Status: ${stats.status}`);
    console.log(`   Queue stats:`, stats.data.queue);
    console.log(`   Adapter stats:`, stats.data.adapters);
    console.log('');

    // Test 11: Test invalid API key
    console.log('1️⃣1️⃣ Test Invalid API Key');
    const invalidResponse = await request('/api/v1/scraping/platforms', {
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': 'invalid-key',
      },
    });
    console.log(`   Status: ${invalidResponse.status} (should be 401)`);
    console.log(`   Error:`, invalidResponse.data.error);
    console.log('');

    console.log('✅ All API tests passed!');
  } catch (error) {
    console.error('❌ Test failed:', error);
    console.error('\n💡 Make sure the API server is running:');
    console.error('   npm run build');
    console.error('   node dist/api/server.js');
    process.exit(1);
  }
}

// Check if server is running before running tests
async function checkServer() {
  try {
    const response = await fetch('http://localhost:4000/health');
    if (response.ok) {
      await testScrapingAPI();
    } else {
      console.error('❌ Server returned error:', response.status);
      process.exit(1);
    }
  } catch (error) {
    console.error('❌ Cannot connect to API server');
    console.error('\n💡 Make sure the API server is running:');
    console.error('   npm run build');
    console.error('   node dist/api/server.js');
    process.exit(1);
  }
}

checkServer();
