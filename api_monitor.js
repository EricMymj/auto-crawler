/**
 * API Discovery and Monitoring Script for Hot100.ai
 * This script monitors network traffic to discover API endpoints
 */

const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');

class Hot100APIMonitor {
  constructor() {
    this.apiCalls = [];
    this.endpoints = new Set();
    this.browser = null;
    this.context = null;
    this.page = null;
  }

  async initialize() {
    // Launch browser with persistent context
    const userDataDir = path.join(__dirname, 'monitor-browser-data');
    this.context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      viewport: { width: 1280, height: 720 },
      // Enable request interception
      ignoreHTTPSErrors: true
    });

    this.page = this.context.pages()[0] || await this.context.newPage();

    // Set up request/response interceptors
    this.setupInterceptors();
  }

  setupInterceptors() {
    // Monitor all requests
    this.page.on('request', request => {
      const url = request.url();
      const method = request.method();

      // Filter for API calls
      if (this.isAPICall(url)) {
        const apiCall = {
          url,
          method,
          headers: request.headers(),
          postData: request.postData(),
          timestamp: new Date().toISOString(),
          resourceType: request.resourceType()
        };

        this.apiCalls.push(apiCall);
        this.endpoints.add(`${method} ${this.extractEndpoint(url)}`);

        console.log(`📡 API Request: ${method} ${url}`);

        // Log POST data if present
        if (request.postData()) {
          try {
            const data = JSON.parse(request.postData());
            console.log('   📦 Payload:', JSON.stringify(data, null, 2));
          } catch (e) {
            console.log('   📦 Payload (raw):', request.postData());
          }
        }
      }
    });

    // Monitor responses
    this.page.on('response', async response => {
      const url = response.url();
      const status = response.status();

      if (this.isAPICall(url)) {
        console.log(`   ✅ Response: ${status}`);

        // Try to capture response body for successful requests
        if (status === 200 || status === 201) {
          try {
            const body = await response.json();

            // Find corresponding request
            const requestIndex = this.apiCalls.findIndex(call =>
              call.url === url && !call.response
            );

            if (requestIndex !== -1) {
              this.apiCalls[requestIndex].response = {
                status,
                body: body,
                headers: response.headers()
              };

              // Analyze response structure
              this.analyzeResponse(url, body);
            }
          } catch (e) {
            // Not JSON response
          }
        }
      }
    });

    // Monitor console logs for additional insights
    this.page.on('console', msg => {
      const text = msg.text();
      if (text.includes('api') || text.includes('API') || text.includes('endpoint')) {
        console.log('🔍 Console:', text);
      }
    });
  }

  isAPICall(url) {
    return url.includes('/api/') ||
           url.includes('supabase') ||
           url.includes('graphql') ||
           url.includes('/v1/') ||
           url.includes('/v2/');
  }

  extractEndpoint(url) {
    try {
      const urlObj = new URL(url);
      return urlObj.pathname;
    } catch (e) {
      return url;
    }
  }

  analyzeResponse(url, body) {
    // Analyze response structure to understand API schema
    if (Array.isArray(body)) {
      console.log(`   📊 Response is array with ${body.length} items`);
      if (body.length > 0) {
        console.log('   📋 Item structure:', Object.keys(body[0]));
      }
    } else if (typeof body === 'object') {
      console.log('   📋 Response structure:', Object.keys(body));
    }
  }

  async monitorSubmissionFlow() {
    console.log('\n🚀 Starting submission flow monitoring...\n');

    // Navigate to hot100.ai
    await this.page.goto('https://www.hot100.ai');

    // Wait for page to load
    await this.page.waitForLoadState('networkidle');

    console.log('📍 On homepage, attempting to navigate to submit page...');

    // Try to click submit button
    const submitLink = await this.page.$('a[href="/submit"], button:has-text("SUBMIT")');
    if (submitLink) {
      await submitLink.click();
      await this.page.waitForLoadState('networkidle');
      console.log('📍 Navigated to submit page');
    }

    // Monitor for 30 seconds while user interacts
    console.log('\n⏰ Monitoring for 30 seconds. Please interact with the site...\n');
    await this.page.waitForTimeout(30000);
  }

  async discoverEndpoints() {
    console.log('\n🔍 Discovering endpoints through navigation...\n');

    const pages = [
      '/',
      '/about',
      '/new',
      '/projects',
      '/submit',
      '/voting-guidelines',
      '/community-rules',
      '/terms-of-service'
    ];

    for (const path of pages) {
      console.log(`📍 Visiting ${path}...`);
      await this.page.goto(`https://www.hot100.ai${path}`);
      await this.page.waitForLoadState('networkidle');
      await this.page.waitForTimeout(2000);
    }
  }

  async exportFindings() {
    const report = {
      timestamp: new Date().toISOString(),
      endpoints: Array.from(this.endpoints),
      apiCalls: this.apiCalls,
      statistics: {
        totalCalls: this.apiCalls.length,
        uniqueEndpoints: this.endpoints.size,
        methods: this.getMethodStats()
      }
    };

    const filename = `hot100ai-api-discovery-${Date.now()}.json`;
    await fs.writeFile(filename, JSON.stringify(report, null, 2));
    console.log(`\n📁 Report saved to ${filename}`);

    // Also create a simplified endpoint list
    const endpointList = Array.from(this.endpoints).map(endpoint => {
      const [method, path] = endpoint.split(' ');
      return { method, path };
    });

    const endpointFile = `hot100ai-endpoints-${Date.now()}.json`;
    await fs.writeFile(endpointFile, JSON.stringify(endpointList, null, 2));
    console.log(`📁 Endpoint list saved to ${endpointFile}`);
  }

  getMethodStats() {
    const stats = {};
    this.apiCalls.forEach(call => {
      stats[call.method] = (stats[call.method] || 0) + 1;
    });
    return stats;
  }

  async generatePostmanCollection() {
    const collection = {
      info: {
        name: 'Hot100.ai API',
        description: 'Auto-discovered API endpoints for Hot100.ai',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
      },
      item: []
    };

    // Group endpoints by base path
    const grouped = {};
    this.apiCalls.forEach(call => {
      const endpoint = this.extractEndpoint(call.url);
      const basePath = endpoint.split('/').slice(0, 3).join('/');

      if (!grouped[basePath]) {
        grouped[basePath] = [];
      }

      grouped[basePath].push({
        name: `${call.method} ${endpoint}`,
        request: {
          method: call.method,
          header: Object.entries(call.headers || {}).map(([key, value]) => ({
            key,
            value
          })),
          url: {
            raw: call.url,
            protocol: 'https',
            host: ['www', 'hot100', 'ai'],
            path: endpoint.split('/').filter(p => p)
          },
          body: call.postData ? {
            mode: 'raw',
            raw: call.postData,
            options: {
              raw: {
                language: 'json'
              }
            }
          } : undefined
        },
        response: call.response ? [{
          name: 'Success Response',
          status: 'OK',
          code: call.response.status,
          body: JSON.stringify(call.response.body, null, 2)
        }] : []
      });
    });

    // Create folders for each group
    Object.entries(grouped).forEach(([folder, requests]) => {
      collection.item.push({
        name: folder,
        item: requests
      });
    });

    const filename = `hot100ai-postman-${Date.now()}.json`;
    await fs.writeFile(filename, JSON.stringify(collection, null, 2));
    console.log(`📁 Postman collection saved to ${filename}`);
  }

  async close() {
    if (this.context) {
      await this.context.close();
    }
  }
}

// Main monitoring function
async function main() {
  const monitor = new Hot100APIMonitor();

  try {
    await monitor.initialize();

    console.log('🔍 Hot100.ai API Monitor Started');
    console.log('=' . repeat(50));

    // Option 1: Automatic discovery
    await monitor.discoverEndpoints();

    // Option 2: Monitor submission flow (requires manual interaction)
    // await monitor.monitorSubmissionFlow();

    // Wait for additional monitoring
    console.log('\n⏰ Continue monitoring for 20 seconds...\n');
    await monitor.page.waitForTimeout(20000);

    // Export findings
    await monitor.exportFindings();

    // Generate Postman collection
    await monitor.generatePostmanCollection();

    // Print summary
    console.log('\n📊 Summary:');
    console.log(`   Total API calls: ${monitor.apiCalls.length}`);
    console.log(`   Unique endpoints: ${monitor.endpoints.size}`);
    console.log('\n📍 Discovered endpoints:');
    monitor.endpoints.forEach(endpoint => {
      console.log(`   - ${endpoint}`);
    });

  } catch (error) {
    console.error('❌ Error:', error);
  } finally {
    await monitor.close();
  }
}

// Run if executed directly
if (require.main === module) {
  main().catch(console.error);
}

module.exports = Hot100APIMonitor;