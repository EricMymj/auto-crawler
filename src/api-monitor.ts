/**
 * API Discovery and Monitoring Script for Hot100.ai
 * TypeScript version with improved type safety
 */

import { chromium, BrowserContext, Page, Request, Response } from 'playwright';
import * as fs from 'fs/promises';
import * as path from 'path';

interface APICall {
  url: string;
  method: string;
  headers: Record<string, string>;
  postData?: string | null;
  timestamp: string;
  resourceType?: string;
  response?: APIResponse;
}

interface APIResponse {
  status: number;
  body: any;
  headers: Record<string, string>;
}

interface APIReport {
  timestamp: string;
  endpoints: string[];
  apiCalls: APICall[];
  statistics: {
    totalCalls: number;
    uniqueEndpoints: number;
    methods: Record<string, number>;
  };
}

interface PostmanRequest {
  name: string;
  request: {
    method: string;
    header: Array<{ key: string; value: string }>;
    url: {
      raw: string;
      protocol: string;
      host: string[];
      path: string[];
    };
    body?: {
      mode: string;
      raw: string;
      options?: {
        raw: {
          language: string;
        };
      };
    };
  };
  response: Array<{
    name: string;
    status: string;
    code: number;
    body: string;
  }>;
}

interface PostmanCollection {
  info: {
    name: string;
    description: string;
    schema: string;
  };
  item: Array<{
    name: string;
    item: PostmanRequest[];
  }>;
}

class Hot100APIMonitor {
  private apiCalls: APICall[] = [];
  private endpoints: Set<string> = new Set();
  private browser: any = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;

  async initialize(): Promise<void> {
    const userDataDir = path.join(__dirname, '..', 'monitor-browser-data');

    this.context = await chromium.launchPersistentContext(userDataDir, {
      headless: false,
      viewport: { width: 1280, height: 720 },
      ignoreHTTPSErrors: true
    });

    this.page = this.context.pages()[0] || await this.context.newPage();
    this.setupInterceptors();
  }

  private setupInterceptors(): void {
    if (!this.page) throw new Error('Page not initialized');

    // Monitor all requests
    this.page.on('request', (request: Request) => {
      const url = request.url();
      const method = request.method();

      if (this.isAPICall(url)) {
        const apiCall: APICall = {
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

        if (request.postData()) {
          try {
            const data = JSON.parse(request.postData() || '{}');
            console.log('   📦 Payload:', JSON.stringify(data, null, 2));
          } catch {
            console.log('   📦 Payload (raw):', request.postData());
          }
        }
      }
    });

    // Monitor responses
    this.page.on('response', async (response: Response) => {
      const url = response.url();
      const status = response.status();

      if (this.isAPICall(url)) {
        console.log(`   ✅ Response: ${status}`);

        if (status === 200 || status === 201) {
          try {
            const body = await response.json();

            const requestIndex = this.apiCalls.findIndex(
              call => call.url === url && !call.response
            );

            if (requestIndex !== -1) {
              this.apiCalls[requestIndex].response = {
                status,
                body,
                headers: response.headers()
              };

              this.analyzeResponse(url, body);
            }
          } catch {
            // Not JSON response
          }
        }
      }
    });

    // Monitor console logs
    this.page.on('console', msg => {
      const text = msg.text();
      if (text.toLowerCase().includes('api') || text.toLowerCase().includes('endpoint')) {
        console.log('🔍 Console:', text);
      }
    });
  }

  private isAPICall(url: string): boolean {
    return url.includes('/api/') ||
           url.includes('supabase') ||
           url.includes('graphql') ||
           url.includes('/v1/') ||
           url.includes('/v2/');
  }

  private extractEndpoint(url: string): string {
    try {
      const urlObj = new URL(url);
      return urlObj.pathname;
    } catch {
      return url;
    }
  }

  private analyzeResponse(url: string, body: any): void {
    if (Array.isArray(body)) {
      console.log(`   📊 Response is array with ${body.length} items`);
      if (body.length > 0) {
        console.log('   📋 Item structure:', Object.keys(body[0]));
      }
    } else if (typeof body === 'object' && body !== null) {
      console.log('   📋 Response structure:', Object.keys(body));
    }
  }

  async monitorSubmissionFlow(): Promise<void> {
    if (!this.page) throw new Error('Page not initialized');

    console.log('\n🚀 Starting submission flow monitoring...\n');

    await this.page.goto('https://www.hot100.ai');
    await this.page.waitForLoadState('networkidle');

    console.log('📍 On homepage, attempting to navigate to submit page...');

    const submitLink = await this.page.$('a[href="/submit"], button:has-text("SUBMIT")');
    if (submitLink) {
      await submitLink.click();
      await this.page.waitForLoadState('networkidle');
      console.log('📍 Navigated to submit page');
    }

    console.log('\n⏰ Monitoring for 30 seconds. Please interact with the site...\n');
    await this.page.waitForTimeout(30000);
  }

  async discoverEndpoints(): Promise<void> {
    if (!this.page) throw new Error('Page not initialized');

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

    for (const pagePath of pages) {
      console.log(`📍 Visiting ${pagePath}...`);
      await this.page.goto(`https://www.hot100.ai${pagePath}`);
      await this.page.waitForLoadState('networkidle');
      await this.page.waitForTimeout(2000);
    }
  }

  async exportFindings(): Promise<void> {
    const report: APIReport = {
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

    const endpointList = Array.from(this.endpoints).map(endpoint => {
      const [method, path] = endpoint.split(' ');
      return { method, path };
    });

    const endpointFile = `hot100ai-endpoints-${Date.now()}.json`;
    await fs.writeFile(endpointFile, JSON.stringify(endpointList, null, 2));
    console.log(`📁 Endpoint list saved to ${endpointFile}`);
  }

  private getMethodStats(): Record<string, number> {
    const stats: Record<string, number> = {};
    this.apiCalls.forEach(call => {
      stats[call.method] = (stats[call.method] || 0) + 1;
    });
    return stats;
  }

  async generatePostmanCollection(): Promise<void> {
    const collection: PostmanCollection = {
      info: {
        name: 'Hot100.ai API',
        description: 'Auto-discovered API endpoints for Hot100.ai',
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
      },
      item: []
    };

    const grouped: Record<string, PostmanRequest[]> = {};

    this.apiCalls.forEach(call => {
      const endpoint = this.extractEndpoint(call.url);
      const basePath = endpoint.split('/').slice(0, 3).join('/');

      if (!grouped[basePath]) {
        grouped[basePath] = [];
      }

      const request: PostmanRequest = {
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
          }
        },
        response: []
      };

      if (call.postData) {
        request.request.body = {
          mode: 'raw',
          raw: call.postData,
          options: {
            raw: {
              language: 'json'
            }
          }
        };
      }

      if (call.response) {
        request.response.push({
          name: 'Success Response',
          status: 'OK',
          code: call.response.status,
          body: JSON.stringify(call.response.body, null, 2)
        });
      }

      grouped[basePath].push(request);
    });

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

  async waitForMonitoring(duration: number = 20000): Promise<void> {
    if (!this.page) throw new Error('Page not initialized');

    console.log(`\n⏰ Continue monitoring for ${duration / 1000} seconds...\n`);
    await this.page.waitForTimeout(duration);
  }

  printSummary(): void {
    console.log('\n📊 Summary:');
    console.log(`   Total API calls: ${this.apiCalls.length}`);
    console.log(`   Unique endpoints: ${this.endpoints.size}`);
    console.log('\n📍 Discovered endpoints:');
    this.endpoints.forEach(endpoint => {
      console.log(`   - ${endpoint}`);
    });
  }

  async close(): Promise<void> {
    if (this.context) {
      await this.context.close();
    }
  }
}

// Main monitoring function
async function main(): Promise<void> {
  const monitor = new Hot100APIMonitor();

  try {
    await monitor.initialize();

    console.log('🔍 Hot100.ai API Monitor Started');
    console.log('='.repeat(50));

    // Option 1: Automatic discovery
    await monitor.discoverEndpoints();

    // Option 2: Monitor submission flow (requires manual interaction)
    // await monitor.monitorSubmissionFlow();

    // Wait for additional monitoring
    await monitor.waitForMonitoring(20000);

    // Export findings
    await monitor.exportFindings();

    // Generate Postman collection
    await monitor.generatePostmanCollection();

    // Print summary
    monitor.printSummary();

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

export default Hot100APIMonitor;
export { APICall, APIResponse, APIReport, PostmanCollection };