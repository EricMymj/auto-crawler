/**
 * Hot100.ai Platform Adapter
 * Handles submissions to Hot100.ai platform
 */

import { BasePlatformAdapter } from './base-platform-adapter';
import {
  PlatformCapabilities,
  PlatformType,
  Content,
  SubmissionResult,
  ContentField,
  Profile
} from '../types/platform.types';

export class Hot100AIAdapter extends BasePlatformAdapter {
  platformId = 'hot100ai';
  platformName = 'Hot100.ai';
  platformType: PlatformType = 'product-launch';

  capabilities: PlatformCapabilities = {
    supportsScheduling: false,
    supportsMedia: true,
    supportsThreads: false,
    requiresApproval: false,
    maxContentLength: 500,
    supportedMediaTypes: ['image/png', 'image/jpeg', 'image/gif', 'image/webp'],
    rateLimits: {
      postsPerDay: 10
    }
  };

  /**
   * Get required fields for Hot100.ai submission
   */
  getRequiredFields(): ContentField[] {
    return [
      {
        name: 'title',
        type: 'text',
        label: 'Product Name',
        required: true,
        maxLength: 100
      },
      {
        name: 'description',
        type: 'textarea',
        label: 'Product Description',
        required: true,
        maxLength: 500
      },
      {
        name: 'url',
        type: 'url',
        label: 'Product URL',
        required: true,
        validation: (value) => {
          try {
            new URL(value);
            return true;
          } catch {
            return false;
          }
        }
      },
      {
        name: 'category',
        type: 'select',
        label: 'Category',
        required: false,
        options: [
          'AI Tools',
          'Developer Tools',
          'Productivity',
          'Design',
          'Marketing',
          'Finance',
          'Education',
          'Health & Fitness',
          'Entertainment',
          'Other'
        ]
      },
      {
        name: 'tags',
        type: 'tags',
        label: 'Tags',
        required: false
      }
    ];
  }

  /**
   * Authenticate with Hot100.ai using Google OAuth
   */
  async authenticate(profile: Profile): Promise<boolean> {
    try {
      await this.initializeBrowser(profile);

      // Navigate to Hot100.ai
      await this.page!.goto('https://hot100.ai', { waitUntil: 'networkidle' });

      // Check if already logged in
      const isLoggedIn = await this.page!.evaluate(() => {
        return document.querySelector('[href="/submit"]') !== null;
      });

      if (isLoggedIn) {
        console.log('✅ Already authenticated with Hot100.ai');

        // Save session
        const storageState = await this.context!.storageState();
        profile.sessionData = storageState;
        profile.status = 'active';

        return true;
      }

      // Click login button
      await this.page!.click('button:has-text("Sign in")');
      await this.page!.waitForTimeout(2000);

      // Click Google OAuth button
      await this.page!.click('button:has-text("Continue with Google")');

      // Wait for Google OAuth popup
      const [popup] = await Promise.all([
        this.page!.waitForEvent('popup'),
        this.page!.waitForTimeout(1000)
      ]);

      // Handle Google OAuth flow (user needs to complete manually if not already logged in)
      if (popup) {
        console.log('🔐 Please complete Google OAuth login...');

        // Wait for OAuth to complete (popup closes)
        await popup.waitForEvent('close', { timeout: 120000 });

        // Wait for redirect back to Hot100.ai
        await this.page!.waitForURL('https://hot100.ai/**', { timeout: 10000 });
        await this.page!.waitForTimeout(3000);

        // Verify login successful
        const loginSuccess = await this.page!.evaluate(() => {
          return document.querySelector('[href="/submit"]') !== null;
        });

        if (loginSuccess) {
          console.log('✅ Successfully authenticated with Hot100.ai');

          // Save session
          const storageState = await this.context!.storageState();
          profile.sessionData = storageState;
          profile.status = 'active';

          return true;
        }
      }

      console.error('❌ Authentication failed');
      profile.status = 'needs-login';
      return false;

    } catch (error) {
      console.error('Authentication error:', error);
      profile.status = 'needs-login';
      return false;
    } finally {
      await this.closeBrowser();
    }
  }

  /**
   * Validate existing session
   */
  async validateSession(profile: Profile): Promise<boolean> {
    if (!profile.sessionData) return false;

    try {
      await this.initializeBrowser(profile);

      // Navigate to Hot100.ai
      await this.page!.goto('https://hot100.ai', { waitUntil: 'networkidle' });

      // Check if logged in
      const isValid = await this.page!.evaluate(() => {
        return document.querySelector('[href="/submit"]') !== null;
      });

      if (isValid) {
        profile.status = 'active';
      } else {
        profile.status = 'needs-login';
      }

      return isValid;

    } catch (error) {
      console.error('Session validation error:', error);
      profile.status = 'needs-login';
      return false;
    } finally {
      await this.closeBrowser();
    }
  }

  /**
   * Submit content to Hot100.ai
   */
  async submit(content: Content, profile: Profile): Promise<SubmissionResult> {
    const startTime = Date.now();

    try {
      // Check rate limits
      if (!await this.checkRateLimit(profile)) {
        return {
          success: false,
          platformId: this.platformId,
          error: 'Rate limit exceeded',
          timestamp: new Date()
        };
      }

      // Validate content
      const validation = this.validateContent(content);
      if (!validation.valid) {
        return {
          success: false,
          platformId: this.platformId,
          error: `Validation failed: ${validation.errors?.map(e => e.message).join(', ')}`,
          timestamp: new Date()
        };
      }

      // Transform content for platform
      const transformed = await this.transformContent(content);

      // Initialize browser with profile
      await this.initializeBrowser(profile);

      // Navigate to submit page
      await this.page!.goto('https://hot100.ai/submit', { waitUntil: 'networkidle' });

      // Check if logged in
      const isLoggedIn = await this.page!.evaluate(() => {
        return document.querySelector('form') !== null;
      });

      if (!isLoggedIn) {
        throw new Error('Not authenticated - please login first');
      }

      // Fill in the form
      await this.fillSubmissionForm(transformed);

      // Submit the form
      await this.page!.click('button[type="submit"]');

      // Wait for submission to complete
      await this.page!.waitForTimeout(3000);

      // Check for success
      const currentUrl = this.page!.url();
      const success = !currentUrl.includes('/submit');

      if (success) {
        // Update profile usage
        profile.usageCount++;
        profile.lastUsed = new Date();
        this.updateRateLimit(profile);

        // Get submission ID from URL if available
        const submissionId = this.extractSubmissionId(currentUrl);

        console.log(`✅ Successfully submitted to ${this.platformName}`);

        return {
          success: true,
          platformId: this.platformId,
          submissionId,
          url: currentUrl,
          timestamp: new Date(),
          response: {
            duration: Date.now() - startTime
          }
        };
      } else {
        // Check for error messages
        const errorMessage = await this.page!.evaluate(() => {
          const errorEl = document.querySelector('.error-message, [role="alert"]');
          return errorEl?.textContent || 'Submission failed';
        });

        throw new Error(errorMessage);
      }

    } catch (error) {
      console.error(`❌ ${this.platformName} submission failed:`, error);

      return {
        success: false,
        platformId: this.platformId,
        error: error instanceof Error ? error.message : 'Unknown error',
        timestamp: new Date(),
        response: {
          duration: Date.now() - startTime
        }
      };
    } finally {
      await this.closeBrowser();
    }
  }

  /**
   * Fill submission form
   */
  private async fillSubmissionForm(content: Content): Promise<void> {
    // Title/Name field
    await this.page!.fill('input[name="name"], input[placeholder*="name" i]', content.title);
    await this.randomWait(500, 1000);

    // Description field
    await this.page!.fill('textarea[name="description"], textarea[placeholder*="description" i]', content.description);
    await this.randomWait(500, 1000);

    // URL field
    if (content.url) {
      await this.page!.fill('input[name="url"], input[type="url"], input[placeholder*="url" i]', content.url);
      await this.randomWait(500, 1000);
    }

    // Category selection
    if (content.category) {
      const categorySelector = 'select[name="category"], [data-testid="category-select"]';
      const categoryExists = await this.page!.$(categorySelector);

      if (categoryExists) {
        await this.page!.selectOption(categorySelector, content.category);
        await this.randomWait(500, 1000);
      }
    }

    // Tags
    if (content.tags && content.tags.length > 0) {
      const tagsInput = await this.page!.$('input[name="tags"], input[placeholder*="tags" i]');

      if (tagsInput) {
        for (const tag of content.tags) {
          await tagsInput.type(tag);
          await this.page!.keyboard.press('Enter');
          await this.randomWait(300, 500);
        }
      }
    }

    // Handle image upload if provided
    if (content.images && content.images.length > 0) {
      const fileInput = await this.page!.$('input[type="file"]');

      if (fileInput && content.images[0].path) {
        await fileInput.setInputFiles(content.images[0].path);
        await this.randomWait(1000, 2000);
      }
    }
  }

  /**
   * Extract submission ID from URL
   */
  private extractSubmissionId(url: string): string | undefined {
    // Example: https://hot100.ai/products/abc123
    const match = url.match(/\/products\/([^\/\?]+)/);
    return match ? match[1] : undefined;
  }
}