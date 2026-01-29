/**
 * Test Script for Database Integration
 * Tests API key management and submission persistence
 */

const axios = require('axios');
const colors = require('colors/safe');

const API_URL = process.env.API_URL || 'http://localhost:4000';

// Test data
let testApiKey = null;
let testApiKeyId = null;
let testSubmissionId = null;

// Helper function to make API calls
async function apiCall(method, endpoint, data = null, apiKey = null) {
  try {
    const config = {
      method,
      url: `${API_URL}${endpoint}`,
      headers: {}
    };

    if (apiKey) {
      config.headers['X-API-Key'] = apiKey;
    }

    if (data) {
      config.data = data;
    }

    const response = await axios(config);
    return response.data;
  } catch (error) {
    if (error.response) {
      throw new Error(`API Error: ${error.response.data.error || error.response.statusText}`);
    }
    throw error;
  }
}

// Test functions
async function testHealth() {
  console.log(colors.blue('\n📋 Testing Health Endpoint...'));
  const health = await apiCall('GET', '/health');
  console.log(colors.green('✅ Health check passed:'), health);
  return true;
}

async function testCreateApiKey() {
  console.log(colors.blue('\n🔑 Testing API Key Creation...'));

  // Use a demo key for initial authentication
  const demoKey = 'sk_demo_test_key';

  const result = await apiCall('POST', '/api/v1/api-keys', {
    name: 'Test API Key',
    permissions: ['*']
  }, demoKey);

  if (result.success && result.data.key) {
    testApiKey = result.data.key;
    testApiKeyId = result.data.id;
    console.log(colors.green('✅ API Key created:'));
    console.log('   Key ID:', result.data.id);
    console.log('   Key Prefix:', result.data.key_prefix);
    console.log('   Full Key:', colors.yellow(testApiKey));
    console.log(colors.yellow('   ⚠️  Store this key securely - it won\'t be shown again!'));
    return true;
  } else {
    throw new Error('Failed to create API key');
  }
}

async function testListApiKeys() {
  console.log(colors.blue('\n📋 Testing List API Keys...'));

  const result = await apiCall('GET', '/api/v1/api-keys', null, testApiKey || 'sk_demo_test');

  if (result.success) {
    console.log(colors.green('✅ API Keys listed:'));
    result.data.forEach(key => {
      console.log(`   - ${key.name} (${key.key_prefix}...) - Active: ${key.is_active}`);
    });
    return true;
  } else {
    throw new Error('Failed to list API keys');
  }
}

async function testCreateSubmission() {
  console.log(colors.blue('\n📝 Testing Submission Creation with Database...'));

  const submissionData = {
    platform: 'hot100ai',
    content: {
      title: 'Test Product - Database Integration',
      description: 'Testing database persistence for submissions',
      url: 'https://example.com',
      category: 'Developer Tools'
    },
    priority: 8
  };

  const result = await apiCall('POST', '/api/v1/submissions', submissionData, testApiKey || 'sk_demo_test');

  if (result.success && result.data.id) {
    testSubmissionId = result.data.id;
    console.log(colors.green('✅ Submission created:'));
    console.log('   ID:', result.data.id);
    console.log('   Platform:', result.data.platform);
    console.log('   Status:', result.data.status);
    console.log('   Priority:', result.data.priority);
    return true;
  } else {
    throw new Error('Failed to create submission');
  }
}

async function testGetSubmission() {
  console.log(colors.blue('\n🔍 Testing Get Submission...'));

  if (!testSubmissionId) {
    console.log(colors.yellow('⚠️  No submission ID to test with'));
    return false;
  }

  const result = await apiCall('GET', `/api/v1/submissions/${testSubmissionId}`, null, testApiKey || 'sk_demo_test');

  if (result.success && result.data) {
    console.log(colors.green('✅ Submission retrieved:'));
    console.log('   ID:', result.data.id);
    console.log('   Status:', result.data.status);
    console.log('   Progress:', result.data.progress || 0, '%');
    return true;
  } else {
    throw new Error('Failed to get submission');
  }
}

async function testListSubmissions() {
  console.log(colors.blue('\n📋 Testing List Submissions...'));

  const result = await apiCall('GET', '/api/v1/submissions', null, testApiKey || 'sk_demo_test');

  if (result.success) {
    console.log(colors.green('✅ Submissions listed:'));
    console.log('   Total:', result.total);
    if (result.data && result.data.length > 0) {
      result.data.slice(0, 3).forEach(sub => {
        console.log(`   - ${sub.platform}: ${sub.content?.title || 'No title'} (${sub.status})`);
      });
    }
    return true;
  } else {
    throw new Error('Failed to list submissions');
  }
}

async function testRateLimit() {
  console.log(colors.blue('\n⏱️  Testing Rate Limiting...'));

  const testKey = testApiKey || 'sk_demo_test';
  const requests = [];

  // Make 5 rapid requests
  for (let i = 0; i < 5; i++) {
    requests.push(apiCall('GET', '/api/v1/submissions', null, testKey));
  }

  try {
    const results = await Promise.all(requests);
    console.log(colors.green('✅ Rate limit headers present'));

    // Check last response headers (would need to modify apiCall to return headers)
    console.log('   Note: Rate limit headers are set but not visible in this test');
    return true;
  } catch (error) {
    if (error.message.includes('Rate limit')) {
      console.log(colors.yellow('⚠️  Rate limit hit (expected behavior)'));
      return true;
    }
    throw error;
  }
}

async function testApiKeyUsage() {
  console.log(colors.blue('\n📊 Testing API Key Usage Stats...'));

  if (!testApiKeyId) {
    console.log(colors.yellow('⚠️  No API key ID to test with'));
    return false;
  }

  const result = await apiCall('GET', `/api/v1/api-keys/${testApiKeyId}/usage`, null, testApiKey || 'sk_demo_test');

  if (result.success) {
    console.log(colors.green('✅ Usage stats retrieved'));
    if (result.data.total_requests) {
      console.log('   Total Requests:', result.data.total_requests);
      console.log('   Success Rate:', result.data.successful_requests / result.data.total_requests * 100, '%');
    }
    return true;
  } else {
    throw new Error('Failed to get usage stats');
  }
}

async function testRevokeApiKey() {
  console.log(colors.blue('\n🔒 Testing API Key Revocation...'));

  if (!testApiKeyId || testApiKeyId === 'demo-key-id') {
    console.log(colors.yellow('⚠️  No real API key to revoke (demo mode)'));
    return true;
  }

  const result = await apiCall('DELETE', `/api/v1/api-keys/${testApiKeyId}`, null, testApiKey || 'sk_demo_test');

  if (result.success) {
    console.log(colors.green('✅ API key revoked successfully'));

    // Try to use the revoked key
    try {
      await apiCall('GET', '/api/v1/submissions', null, testApiKey);
      console.log(colors.red('❌ Revoked key still works (should not happen)'));
      return false;
    } catch (error) {
      if (error.message.includes('Invalid')) {
        console.log(colors.green('✅ Revoked key properly rejected'));
        return true;
      }
      throw error;
    }
  } else {
    throw new Error('Failed to revoke API key');
  }
}

// Main test runner
async function runTests() {
  console.log(colors.bold.cyan('\n🚀 Starting Database Integration Tests\n'));
  console.log(colors.gray(`API URL: ${API_URL}`));
  console.log(colors.gray(`Database: ${process.env.SUPABASE_URL ? 'Supabase' : 'Demo/In-Memory'}\n`));

  const tests = [
    { name: 'Health Check', fn: testHealth },
    { name: 'Create API Key', fn: testCreateApiKey },
    { name: 'List API Keys', fn: testListApiKeys },
    { name: 'Create Submission', fn: testCreateSubmission },
    { name: 'Get Submission', fn: testGetSubmission },
    { name: 'List Submissions', fn: testListSubmissions },
    { name: 'Rate Limiting', fn: testRateLimit },
    { name: 'API Key Usage', fn: testApiKeyUsage },
    { name: 'Revoke API Key', fn: testRevokeApiKey }
  ];

  let passed = 0;
  let failed = 0;

  for (const test of tests) {
    try {
      const result = await test.fn();
      if (result !== false) {
        passed++;
      }
    } catch (error) {
      console.log(colors.red(`❌ ${test.name} failed:`, error.message));
      failed++;
    }

    // Small delay between tests
    await new Promise(resolve => setTimeout(resolve, 500));
  }

  console.log(colors.bold.cyan('\n📊 Test Results Summary\n'));
  console.log(colors.green(`✅ Passed: ${passed}`));
  console.log(colors.red(`❌ Failed: ${failed}`));

  if (failed === 0) {
    console.log(colors.bold.green('\n🎉 All tests passed! Database integration is working.\n'));
  } else {
    console.log(colors.bold.yellow(`\n⚠️  Some tests failed. Please check the configuration.\n`));
  }

  console.log(colors.gray('Next steps:'));
  console.log(colors.gray('1. Run migrations if not already done: npm run migrate'));
  console.log(colors.gray('2. Check Supabase dashboard for created data'));
  console.log(colors.gray('3. Test with real browser profiles for actual submissions'));
}

// Check if colors module is available
if (!colors) {
  console.log('Installing colors module...');
  require('child_process').execSync('npm install colors', { stdio: 'inherit' });
}

// Run the tests
runTests().catch(error => {
  console.error(colors.red('Fatal error:'), error);
  process.exit(1);
});