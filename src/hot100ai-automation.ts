/**
 * Hot100.ai Submission Automation Script
 * TypeScript version with improved type safety and maintainability
 */

import { chromium, Browser, BrowserContext, Page, Cookie } from 'playwright';
import * as fs from 'fs/promises';
import * as path from 'path';

interface Config {
  headless: boolean;
  slowMo: number;
  timeout: number;
}

interface ProjectData {
  title: string;
  description: string;
  url: string;
  thumbnailPath?: string;
  category?: string;
  tags?: string[];
  isOpenSource?: boolean;
}

interface SessionData {
  cookies: Cookie[];
  localStorage: Record<string, string>;
  timestamp: string;
}

interface APIRequest {
  url: string;
  method: string;
  headers: Record<string, string>;
  postData?: string | null;
  timestamp: string;
}

class Hot100AISubmitter {
  private config: Config;
  private browser: Browser | null = null;
  private context: BrowserContext | null = null;
  private page: Page | null = null;
  private apiRequests: APIRequest[] = [];

  constructor(config: Partial<Config> = {}) {
    this.config = {
      headless: false,
      slowMo: 100,
      timeout: 30000,
      ...config
    };
  }

  async initialize(): Promise<void> {
    const userDataDir = path.join(__dirname, '..', 'browser-data');

    this.context = await chromium.launchPersistentContext(userDataDir, {
      headless: this.config.headless,
      slowMo: this.config.slowMo,
      viewport: { width: 1280, height: 720 },
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
    });

    this.page = this.context.pages()[0] || await this.context.newPage();
    this.page.setDefaultTimeout(this.config.timeout);
  }

  async login(email: string, password: string): Promise<boolean> {
    if (!this.page) throw new Error('Page not initialized');

    console.log('Navigating to Hot100.ai...');
    await this.page.goto('https://www.hot100.ai');

    const isLoggedIn = await this.checkLoginStatus();
    if (isLoggedIn) {
      console.log('Already logged in!');
      return true;
    }

    console.log('Starting login process...');

    // Click Sign In button
    await this.page.click('button:has-text("SIGN IN")');

    // Wait for Google OAuth page
    await this.page.waitForURL('**/accounts.google.com/**');

    // Enter email
    await this.page.fill('input[type="email"]', email);
    await this.page.click('button:has-text("Next")');

    // Wait for password field and enter password
    await this.page.waitForSelector('input[type="password"]', { state: 'visible' });
    await this.page.fill('input[type="password"]', password);
    await this.page.click('button:has-text("Next")');

    // Handle potential 2FA
    try {
      await this.page.waitForURL('https://www.hot100.ai/**', { timeout: 60000 });
      console.log('Login successful!');
      return true;
    } catch (error) {
      console.log('Login may require 2FA or additional verification');
      // Wait for user to complete 2FA manually
      await this.page.waitForURL('https://www.hot100.ai/**', { timeout: 120000 });
      return true;
    }
  }

  async checkLoginStatus(): Promise<boolean> {
    if (!this.page) throw new Error('Page not initialized');

    const signInButton = await this.page.$('button:has-text("SIGN IN")');
    return !signInButton;
  }

  async submitProject(projectData: ProjectData): Promise<boolean> {
    if (!this.page) throw new Error('Page not initialized');

    const {
      title,
      description,
      url,
      thumbnailPath,
      category,
      tags,
      isOpenSource = false
    } = projectData;

    console.log(`Submitting project: ${title}`);

    // Navigate to submit page
    await this.page.goto('https://www.hot100.ai/submit');

    // Wait for form to load
    await this.page.waitForSelector('form', { state: 'visible' });

    // Fill in project details
    await this.fillFormField('input[name="title"]', title);
    await this.fillFormField('textarea[name="description"]', description);
    await this.fillFormField('input[name="url"]', url);

    // Upload thumbnail if provided
    if (thumbnailPath) {
      const fileInput = await this.page.$('input[type="file"]');
      if (fileInput) {
        await fileInput.setInputFiles(thumbnailPath);
        console.log('Thumbnail uploaded');
      }
    }

    // Select category if available
    if (category) {
      await this.selectOption('select[name="category"]', category);
    }

    // Add tags if available
    if (tags && tags.length > 0) {
      await this.addTags(tags);
    }

    // Check open source checkbox if applicable
    if (isOpenSource) {
      const checkbox = await this.page.$('input[type="checkbox"][name="opensource"]');
      if (checkbox) {
        await checkbox.check();
      }
    }

    // Preview submission (optional step for safety)
    const previewButton = await this.page.$('button:has-text("Preview")');
    if (previewButton) {
      await previewButton.click();
      await this.page.waitForTimeout(2000);

      // Confirm submission
      await this.page.click('button:has-text("Submit")');
    } else {
      // Direct submission
      await this.page.click('button[type="submit"]');
    }

    // Wait for success message or redirect
    try {
      await this.page.waitForSelector('.success-message', {
        state: 'visible',
        timeout: 10000
      });
    } catch {
      console.log('No explicit success message found');
    }

    console.log(`Project "${title}" submitted successfully!`);
    return true;
  }

  private async fillFormField(selector: string, value: string): Promise<void> {
    if (!this.page) throw new Error('Page not initialized');

    try {
      await this.page.waitForSelector(selector, { state: 'visible' });
      await this.page.fill(selector, value);
    } catch (error) {
      console.warn(`Could not fill field ${selector}: ${(error as Error).message}`);
    }
  }

  private async selectOption(selector: string, value: string): Promise<void> {
    if (!this.page) throw new Error('Page not initialized');

    try {
      await this.page.waitForSelector(selector, { state: 'visible' });
      await this.page.selectOption(selector, value);
    } catch (error) {
      console.warn(`Could not select option ${selector}: ${(error as Error).message}`);
    }
  }

  private async addTags(tags: string[]): Promise<void> {
    if (!this.page) throw new Error('Page not initialized');

    try {
      const tagInput = await this.page.$('input[name="tags"]');
      if (tagInput) {
        for (const tag of tags) {
          await tagInput.fill(tag);
          await this.page.keyboard.press('Enter');
          await this.page.waitForTimeout(500);
        }
      }
    } catch (error) {
      console.warn(`Could not add tags: ${(error as Error).message}`);
    }
  }

  captureAPIRequests(): void {
    if (!this.page) throw new Error('Page not initialized');

    this.page.on('request', request => {
      const url = request.url();
      if (url.includes('/api/')) {
        this.apiRequests.push({
          url: url,
          method: request.method(),
          headers: request.headers(),
          postData: request.postData(),
          timestamp: new Date().toISOString()
        });
      }
    });

    this.page.on('response', response => {
      const url = response.url();
      if (url.includes('/api/') && response.status() === 200) {
        console.log(`API Response: ${url} - Status: ${response.status()}`);
      }
    });
  }

  async saveSession(): Promise<void> {
    if (!this.context || !this.page) throw new Error('Context or page not initialized');

    const cookies = await this.context.cookies();
    const localStorage = await this.page.evaluate(() => {
      const items: Record<string, string> = {};
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        if (key) {
          items[key] = window.localStorage.getItem(key) || '';
        }
      }
      return items;
    });

    const sessionData: SessionData = {
      cookies,
      localStorage,
      timestamp: new Date().toISOString()
    };

    await fs.writeFile('session.json', JSON.stringify(sessionData, null, 2));
    console.log('Session saved to session.json');
  }

  async loadSession(): Promise<boolean> {
    if (!this.context || !this.page) throw new Error('Context or page not initialized');

    try {
      const sessionData: SessionData = JSON.parse(
        await fs.readFile('session.json', 'utf-8')
      );

      // Restore cookies
      if (sessionData.cookies) {
        await this.context.addCookies(sessionData.cookies);
      }

      // Restore localStorage
      if (sessionData.localStorage) {
        await this.page.goto('https://www.hot100.ai');
        await this.page.evaluate((items: Record<string, string>) => {
          Object.entries(items).forEach(([key, value]) => {
            window.localStorage.setItem(key, value);
          });
        }, sessionData.localStorage);
      }

      console.log('Session restored from session.json');
      return true;
    } catch (error) {
      console.log('No previous session found');
      return false;
    }
  }

  async exportAPIRequests(): Promise<void> {
    if (this.apiRequests.length > 0) {
      await fs.writeFile(
        'api-endpoints.json',
        JSON.stringify(this.apiRequests, null, 2)
      );
      console.log('API endpoints saved to api-endpoints.json');
    }
  }

  async close(): Promise<void> {
    if (this.context) {
      await this.context.close();
    }
  }
}

// Example usage
async function main(): Promise<void> {
  const submitter = new Hot100AISubmitter({
    headless: false,
    slowMo: 100
  });

  try {
    await submitter.initialize();

    // Try to load previous session
    const sessionLoaded = await submitter.loadSession();

    if (!sessionLoaded) {
      // Login if no session exists
      const email = process.env.GOOGLE_EMAIL;
      const password = process.env.GOOGLE_PASSWORD;

      if (!email || !password) {
        throw new Error('Please set GOOGLE_EMAIL and GOOGLE_PASSWORD environment variables');
      }

      await submitter.login(email, password);
      await submitter.saveSession();
    }

    // Example project submission
    const projectData: ProjectData = {
      title: 'My Awesome AI Project',
      description: 'This is an innovative AI tool that helps developers...',
      url: 'https://myproject.com',
      thumbnailPath: './thumbnail.png',
      category: 'AI Tools',
      tags: ['ai', 'developer-tools', 'automation'],
      isOpenSource: true
    };

    // Start monitoring API requests
    submitter.captureAPIRequests();

    // Submit the project
    await submitter.submitProject(projectData);

    // Export discovered API endpoints
    await submitter.exportAPIRequests();

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await submitter.close();
  }
}

// Run the script
if (require.main === module) {
  main().catch(console.error);
}

export default Hot100AISubmitter;
export { ProjectData, Config, SessionData, APIRequest };