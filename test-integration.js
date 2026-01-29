/**
 * Integration Test: API → Extension → Scraper → Result
 * Tests the full scraping workflow
 */

const API_BASE = 'http://localhost:4000';
const API_KEY = 'sk-test-integration-1234567890';

/**
 * Test 1: Create a scraping task
 */
async function testCreateTask() {
  console.log('\n📝 Test 1: Creating scraping task...');

  const response = await fetch(`${API_BASE}/api/v1/scraping/tasks`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
    body: JSON.stringify({
      platformId: 'hot100ai',
      action: 'scrape-list',
      target: {
        url: 'https://www.hot100.ai',
      },
      context: {
        priority: 1,
        timeout: 30000,
        retryCount: 3,
      },
    }),
  });

  const data = await response.json();

  if (response.ok) {
    console.log('✅ Task created successfully');
    console.log(`   Task ID: ${data.task.id}`);
    console.log(`   Platform: ${data.task.platformId}`);
    console.log(`   Status: ${data.task.status}`);
    return data.task;
  } else {
    console.error('❌ Failed to create task:', data.error);
    throw new Error(data.error);
  }
}

/**
 * Test 2: Poll for pending tasks
 */
async function testPollTasks() {
  console.log('\n📡 Test 2: Polling for pending tasks...');

  const response = await fetch(`${API_BASE}/api/v1/scraping/tasks/pending`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`✅ Poll successful, found ${data.tasks?.length || 0} tasks`);
    if (data.tasks && data.tasks.length > 0) {
      data.tasks.forEach((task) => {
        console.log(`   - Task ${task.id}: ${task.platformId} (${task.status})`);
      });
    }
    return data.tasks || [];
  } else {
    console.error('❌ Failed to poll tasks:', data.error);
    throw new Error(data.error);
  }
}

/**
 * Test 3: Get available platforms
 */
async function testGetPlatforms() {
  console.log('\n🔧 Test 3: Getting available platforms...');

  const response = await fetch(`${API_BASE}/api/v1/scraping/platforms`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
  });

  const data = await response.json();

  if (response.ok) {
    console.log(`✅ Platforms retrieved: ${data.platforms?.length || 0}`);
    if (data.platforms) {
      data.platforms.forEach((platform) => {
        console.log(`   - ${platform.platformId}: ${platform.platformName || 'Unknown'}`);
      });
    }
    return data.platforms || [];
  } else {
    console.error('❌ Failed to get platforms:', data.error);
    throw new Error(data.error);
  }
}

/**
 * Test 4: Start task processing
 */
async function testStartTask(taskId) {
  console.log(`\n▶️  Test 4: Starting task ${taskId}...`);

  const response = await fetch(`${API_BASE}/api/v1/scraping/tasks/${taskId}/start`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
  });

  const data = await response.json();

  if (response.ok) {
    console.log('✅ Task started successfully');
    console.log(`   Status: ${data.task.status}`);
    return data.task;
  } else {
    console.error('❌ Failed to start task:', data.error);
    throw new Error(data.error);
  }
}

/**
 * Test 5: Submit scraping result
 */
async function testSubmitResult(taskId) {
  console.log(`\n✅ Test 5: Submitting result for task ${taskId}...`);

  const mockResult = {
    taskId: taskId,
    platformId: 'hot100ai',
    success: true,
    data: {
      items: [
        {
          id: 'test-item-1',
          title: 'Test Product 1',
          description: 'This is a test product',
          url: 'https://www.hot100.ai/product/1',
          thumbnail: 'https://example.com/image.jpg',
          metadata: {
            platform: 'hot100ai',
            scrapedAt: new Date().toISOString(),
          },
        },
      ],
      pageInfo: {
        currentPage: 1,
        totalPages: 1,
        hasNextPage: false,
      },
    },
    timestamp: new Date().toISOString(),
    executionTime: 1500,
  };

  const response = await fetch(`${API_BASE}/api/v1/scraping/tasks/${taskId}/result`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
    body: JSON.stringify(mockResult),
  });

  const data = await response.json();

  if (response.ok) {
    console.log('✅ Result submitted successfully');
    console.log(`   Success: ${data.success}`);
    return data;
  } else {
    console.error('❌ Failed to submit result:', data.error);
    throw new Error(data.error);
  }
}

/**
 * Test 6: Get task status
 */
async function testGetTaskStatus(taskId) {
  console.log(`\n📊 Test 6: Getting task status for ${taskId}...`);

  const response = await fetch(`${API_BASE}/api/v1/scraping/tasks/${taskId}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
  });

  const data = await response.json();

  if (response.ok) {
    console.log('✅ Task status retrieved');
    console.log(`   Status: ${data.task.status}`);
    console.log(`   Created: ${data.task.createdAt}`);
    if (data.result) {
      console.log(`   Has result: Yes`);
    }
    return data;
  } else {
    console.error('❌ Failed to get task status:', data.error);
    throw new Error(data.error);
  }
}

/**
 * Test 7: Get queue statistics
 */
async function testGetStats() {
  console.log('\n📈 Test 7: Getting queue statistics...');

  const response = await fetch(`${API_BASE}/api/v1/scraping/stats`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-API-Key': API_KEY,
    },
  });

  const data = await response.json();

  if (response.ok) {
    console.log('✅ Statistics retrieved');
    console.log(`   Queue Stats:`, JSON.stringify(data.queue || {}, null, 2));
    console.log(`   Adapters: ${data.adapters?.length || 0}`);
    return data;
  } else {
    console.error('❌ Failed to get stats:', data.error);
    throw new Error(data.error);
  }
}

/**
 * Run all integration tests
 */
async function runIntegrationTests() {
  console.log('╔════════════════════════════════════════════════════════╗');
  console.log('║   Integration Test: Scraping API & Extension          ║');
  console.log('╚════════════════════════════════════════════════════════╝');

  const results = {
    passed: 0,
    failed: 0,
    tests: [],
  };

  try {
    // Test 3: Get platforms first (no task needed)
    await testGetPlatforms();
    results.passed++;
    results.tests.push({ name: 'Get Platforms', status: 'PASS' });

    // Test 1: Create task
    const task = await testCreateTask();
    results.passed++;
    results.tests.push({ name: 'Create Task', status: 'PASS' });

    // Test 2: Poll tasks
    await testPollTasks();
    results.passed++;
    results.tests.push({ name: 'Poll Tasks', status: 'PASS' });

    // Test 4: Start task
    await testStartTask(task.id);
    results.passed++;
    results.tests.push({ name: 'Start Task', status: 'PASS' });

    // Test 5: Submit result
    await testSubmitResult(task.id);
    results.passed++;
    results.tests.push({ name: 'Submit Result', status: 'PASS' });

    // Test 6: Get task status
    await testGetTaskStatus(task.id);
    results.passed++;
    results.tests.push({ name: 'Get Task Status', status: 'PASS' });

    // Test 7: Get stats
    await testGetStats();
    results.passed++;
    results.tests.push({ name: 'Get Stats', status: 'PASS' });

  } catch (error) {
    console.error('\n❌ Test failed with error:', error);
    results.failed++;
    results.tests.push({ name: 'Unknown', status: 'FAIL', error: String(error) });
  }

  // Print summary
  console.log('\n╔════════════════════════════════════════════════════════╗');
  console.log('║                   Test Summary                          ║');
  console.log('╚════════════════════════════════════════════════════════╝');
  console.log(`Total Tests: ${results.passed + results.failed}`);
  console.log(`✅ Passed: ${results.passed}`);
  console.log(`❌ Failed: ${results.failed}`);
  console.log(`Success Rate: ${((results.passed / (results.passed + results.failed)) * 100).toFixed(1)}%`);

  return results;
}

// Run tests
runIntegrationTests()
    .then((results) => {
      process.exit(results.failed > 0 ? 1 : 0);
    })
    .catch((error) => {
      console.error('Fatal error:', error);
      process.exit(1);
    });
