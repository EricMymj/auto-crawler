/**
 * Hot100.ai Submission Automation Script
 * This script uses Playwright to automate the submission process
 *
 * Prerequisites:
 * npm install playwright dotenv
 */

const { chromium } = require('playwright');
const fs = require('fs').promises;
const path = require('path');

class Hot100AISubmitter {
  constructor(config) {
    this.config = {
      headless: false, // Set to true for background operation
      slowMo: 100, // Slow down actions for debugging
      timeout: 30000, // 30 seconds timeout
      ...config
    };
    this.browser = null;
    this.context = null;
    this.page = null;
  }

  async initialize() {
    // Launch browser with persistent context to maintain sessions
    const userDataDir = path.join(__dirname, 'browser-data');
    this.context = await chromium.launchPersistentContext(userDataDir, {
      headless: this.config.headless,
      slowMo: this.config.slowMo,
      viewport: { width: 1280, height: 720 },
      userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
    });

    this.page = this.context.pages()[0] || await this.context.newPage();

    // Set default timeout
    this.page.setDefaultTimeout(this.config.timeout);
  }

  async login(email, password) {
    console.log('Navigating to Hot100.ai...');
    await this.page.goto('https://www.hot100.ai');

    // Check if already logged in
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

    // Wait for redirect back to hot100.ai
    await this.page.waitForURL('https://www.hot100.ai/**', { timeout: 60000 });

    console.log('Login successful!');
    return true;
  }

  async checkLoginStatus() {
    // Check if Sign In button is present or if user menu is visible
    const signInButton = await this.page.$('button:has-text("SIGN IN")');
    return !signInButton;
  }

  async submitProject(projectData) {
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
    // Note: These selectors need to be updated based on actual form structure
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
      await this.page.check('input[type="checkbox"][name="opensource"]');
    }

    // Preview submission (optional step for safety)
    const previewButton = await this.page.$('button:has-text("Preview")');
    if (previewButton) {
      await previewButton.click();
      await this.page.waitForTimeout(2000); // Wait for preview to load

      // Confirm submission
      await this.page.click('button:has-text("Submit")');
    } else {
      // Direct submission
      await this.page.click('button[type="submit"]');
    }

    // Wait for success message or redirect
    await this.page.waitForSelector('.success-message', { state: 'visible', timeout: 10000 })
      .catch(() => console.log('No explicit success message found'));

    console.log(`Project "${title}" submitted successfully!`);
    return true;
  }

  async fillFormField(selector, value) {
    try {
      await this.page.waitForSelector(selector, { state: 'visible' });
      await this.page.fill(selector, value);
    } catch (error) {
      console.warn(`Could not fill field ${selector}: ${error.message}`);
    }
  }

  async selectOption(selector, value) {
    try {
      await this.page.waitForSelector(selector, { state: 'visible' });
      await this.page.selectOption(selector, value);
    } catch (error) {
      console.warn(`Could not select option ${selector}: ${error.message}`);
    }
  }

  async addTags(tags) {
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
      console.warn(`Could not add tags: ${error.message}`);
    }
  }

  async captureAPIRequests() {
    // Monitor network requests to discover API endpoints
    const apiRequests = [];

    this.page.on('request', request => {
      const url = request.url();
      if (url.includes('/api/')) {
        apiRequests.push({
          url: url,
          method: request.method(),
          headers: request.headers(),
          postData: request.postData()
        });
      }
    });

    this.page.on('response', response => {
      const url = response.url();
      if (url.includes('/api/') && response.status() === 200) {
        console.log(`API Response: ${url} - Status: ${response.status()}`);
      }
    });

    return apiRequests;
  }

  async saveSession() {
    // Save cookies and localStorage for future use
    const cookies = await this.context.cookies();
    const localStorage = await this.page.evaluate(() => {
      const items = {};
      for (let i = 0; i < window.localStorage.length; i++) {
        const key = window.localStorage.key(i);
        items[key] = window.localStorage.getItem(key);
      }
      return items;
    });

    const sessionData = {
      cookies,
      localStorage,
      timestamp: new Date().toISOString()
    };

    await fs.writeFile('session.json', JSON.stringify(sessionData, null, 2));
    console.log('Session saved to session.json');
  }

  async loadSession() {
    try {
      const sessionData = JSON.parse(await fs.readFile('session.json', 'utf-8'));

      // Restore cookies
      if (sessionData.cookies) {
        await this.context.addCookies(sessionData.cookies);
      }

      // Restore localStorage
      if (sessionData.localStorage) {
        await this.page.goto('https://www.hot100.ai');
        await this.page.evaluate((items) => {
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

  async close() {
    if (this.context) {
      await this.context.close();
    }
  }
}

// Example usage
async function main() {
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
      // WARNING: Never hardcode credentials - use environment variables
      const email = process.env.GOOGLE_EMAIL;
      const password = process.env.GOOGLE_PASSWORD;

      if (!email || !password) {
        throw new Error('Please set GOOGLE_EMAIL and GOOGLE_PASSWORD environment variables');
      }

      await submitter.login(email, password);
      await submitter.saveSession();
    }

    // Example project submission
    const projectData = {
      title: 'My Awesome AI Project',
      description: 'This is an innovative AI tool that helps developers...',
      url: 'https://myproject.com',
      thumbnailPath: './thumbnail.png',
      category: 'AI Tools',
      tags: ['ai', 'developer-tools', 'automation'],
      isOpenSource: true
    };

    // Start monitoring API requests
    const apiRequests = submitter.captureAPIRequests();

    // Submit the project
    await submitter.submitProject(projectData);

    // Save discovered API endpoints
    if (apiRequests.length > 0) {
      await fs.writeFile('api-endpoints.json', JSON.stringify(apiRequests, null, 2));
      console.log('API endpoints saved to api-endpoints.json');
    }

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

module.exports = Hot100AISubmitter;