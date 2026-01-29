/**
 * Product Hunt Platform Adapter
 * Handles submissions to Product Hunt platform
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

export class ProductHuntAdapter extends BasePlatformAdapter {
  platformId = 'producthunt';
  platformName = 'Product Hunt';
  platformType: PlatformType = 'product-launch';

  capabilities: PlatformCapabilities = {
    supportsScheduling: true,
    supportsMedia: true,
    supportsThreads: false,
    requiresApproval: false,
    maxContentLength: 500,
    supportedMediaTypes: ['image/png', 'image/jpeg', 'image/gif'],
    rateLimits: {
      postsPerDay: 1
    }
  };

  /**
   * Get required fields for Product Hunt submission
   */
  getRequiredFields(): ContentField[] {
    return [
      {
        name: 'title',
        type: 'text',
        label: 'Product Name',
        required: true,
        maxLength: 60
      },
      {
        name: 'tagline',
        type: 'text',
        label: 'Tagline',
        required: true,
        maxLength: 60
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
        name: 'topics',
        type: 'tags',
        label: 'Topics',
        required: true
      },
      {
        name: 'gallery',
        type: 'image',
        label: 'Gallery Images',
        required: false
      }
    ];
  }

  /**
   * Authenticate with Product Hunt
   */
  async authenticate(profile: Profile): Promise<boolean> {
    try {
      await this.initializeBrowser(profile);

      // Navigate to Product Hunt
      await this.page!.goto('https://www.producthunt.com', { waitUntil: 'networkidle' });

      // Check if already logged in
      const isLoggedIn = await this.page!.evaluate(() => {
        return document.querySelector('[href="/posts/new"]') !== null ||
               document.querySelector('[data-test="user-menu"]') !== null;
      });

      if (isLoggedIn) {
        console.log('✅ Already authenticated with Product Hunt');

        // Save session
        const storageState = await this.context!.storageState();
        profile.sessionData = storageState;
        profile.status = 'active';

        return true;
      }

      // Click sign in button
      await this.page!.click('[data-test="sign-in-button"], a[href="/login"]');
      await this.page!.waitForTimeout(2000);

      // Handle OAuth flow (Google, Twitter, etc.)
      console.log('🔐 Please complete Product Hunt login...');

      // Wait for manual login completion
      await this.page!.waitForSelector('[href="/posts/new"], [data-test="user-menu"]', {
        timeout: 120000
      });

      // Save session after successful login
      const storageState = await this.context!.storageState();
      profile.sessionData = storageState;
      profile.status = 'active';

      console.log('✅ Successfully authenticated with Product Hunt');
      return true;

    } catch (error) {
      console.error('Authentication error:', error);
      profile.status = 'needs-login';
      return false;
    } finally {
      await this.closeBrowser();
    }
  }

  /**
   * Submit content to Product Hunt
   */
  async submit(content: Content, profile: Profile): Promise<SubmissionResult> {
    const startTime = Date.now();

    try {
      // Check rate limits (1 product per day)
      if (!await this.checkRateLimit(profile)) {
        return {
          success: false,
          platformId: this.platformId,
          error: 'Rate limit exceeded - only 1 product per day allowed',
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
      await this.page!.goto('https://www.producthunt.com/posts/new', { waitUntil: 'networkidle' });

      // Check if logged in
      const isLoggedIn = await this.page!.evaluate(() => {
        return document.querySelector('form') !== null ||
               document.querySelector('[data-test="post-form"]') !== null;
      });

      if (!isLoggedIn) {
        throw new Error('Not authenticated - please login first');
      }

      // Fill in the form
      await this.fillProductHuntForm(transformed);

      // Handle scheduling if specified
      if (content.platformOverrides?.producthunt?.customFields?.scheduledTime) {
        await this.scheduleProductLaunch(content.platformOverrides.producthunt.customFields.scheduledTime);
      }

      // Submit or save draft
      const submitButton = await this.page!.$('[data-test="submit-button"], button[type="submit"]:has-text("Launch")')

      if (submitButton) {
        await submitButton.click();
        await this.page!.waitForTimeout(3000);
      }

      // Check for success
      const currentUrl = this.page!.url();
      const success = currentUrl.includes('/posts/') && !currentUrl.includes('/new');

      if (success) {
        // Update profile usage
        profile.usageCount++;
        profile.lastUsed = new Date();

        // Set rate limit reset to next day 12:01 AM PST
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(0, 1, 0, 0);
        this.updateRateLimit(profile, tomorrow);

        // Extract submission ID
        const submissionId = this.extractProductId(currentUrl);

        console.log(`✅ Successfully submitted to ${this.platformName}`);

        return {
          success: true,
          platformId: this.platformId,
          submissionId,
          url: currentUrl,
          timestamp: new Date(),
          response: {
            duration: Date.now() - startTime,
            launchTime: content.platformOverrides?.producthunt?.customFields?.scheduledTime
          }
        };
      } else {
        // Check for error messages
        const errorMessage = await this.page!.evaluate(() => {
          const errorEl = document.querySelector('[role="alert"], .error-message');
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
   * Fill Product Hunt submission form
   */
  private async fillProductHuntForm(content: Content): Promise<void> {
    // Product name
    await this.page!.fill('input[name="name"], input[placeholder*="Product Name"]', content.title);
    await this.randomWait(500, 1000);

    // Tagline
    const tagline = content.platformOverrides?.producthunt?.customFields?.tagline ||
                    content.description.substring(0, 60);
    await this.page!.fill('input[name="tagline"], input[placeholder*="Tagline"]', tagline);
    await this.randomWait(500, 1000);

    // Description
    await this.page!.fill('textarea[name="description"], div[contenteditable="true"]', content.description);
    await this.randomWait(500, 1000);

    // Product URL
    if (content.url) {
      await this.page!.fill('input[name="url"], input[type="url"]', content.url);
      await this.randomWait(500, 1000);
    }

    // Topics (similar to tags)
    if (content.tags && content.tags.length > 0) {
      const topicsInput = await this.page!.$('input[placeholder*="Topics"], input[name="topics"]');

      if (topicsInput) {
        for (const tag of content.tags.slice(0, 3)) { // Product Hunt limits to 3 topics
          await topicsInput.type(tag);
          await this.page!.keyboard.press('Enter');
          await this.randomWait(300, 500);
        }
      }
    }

    // Gallery images
    if (content.images && content.images.length > 0) {
      const galleryInput = await this.page!.$('input[type="file"][accept*="image"]');

      if (galleryInput && content.images[0].path) {
        const imagePaths = content.images
          .filter(img => img.path)
          .map(img => img.path!)
          .slice(0, 5); // Product Hunt allows up to 5 gallery images

        await galleryInput.setInputFiles(imagePaths);
        await this.randomWait(2000, 3000);
      }
    }

    // Twitter handle (optional)
    const twitterInput = await this.page!.$('input[name="twitter"], input[placeholder*="Twitter"]');
    if (twitterInput && content.platformOverrides?.producthunt?.customFields?.twitter) {
      await twitterInput.fill(content.platformOverrides.producthunt.customFields.twitter);
      await this.randomWait(300, 500);
    }
  }

  /**
   * Schedule product launch for specific time
   */
  private async scheduleProductLaunch(scheduledTime: Date): Promise<void> {
    // Click schedule button if available
    const scheduleButton = await this.page!.$('button:has-text("Schedule"), [data-test="schedule-button"]');

    if (scheduleButton) {
      await scheduleButton.click();
      await this.randomWait(500, 1000);

      // Set date
      const dateInput = await this.page!.$('input[type="date"], input[placeholder*="Date"]');
      if (dateInput) {
        const dateStr = scheduledTime.toISOString().split('T')[0];
        await dateInput.fill(dateStr);
        await this.randomWait(300, 500);
      }

      // Set time (Product Hunt typically launches at 12:01 AM PST)
      const timeInput = await this.page!.$('input[type="time"], input[placeholder*="Time"]');
      if (timeInput) {
        await timeInput.fill('00:01');
        await this.randomWait(300, 500);
      }
    }
  }

  /**
   * Extract product ID from URL
   */
  private extractProductId(url: string): string | undefined {
    // Example: https://www.producthunt.com/posts/product-name-123
    const match = url.match(/\/posts\/([^\/\?]+)/);
    return match ? match[1] : undefined;
  }

  /**
   * Schedule submission (Product Hunt specific)
   */
  async scheduleSubmission?(
    content: Content,
    profile: Profile,
    scheduledTime: Date
  ): Promise<string> {
    // Product Hunt launches are typically scheduled for 12:01 AM PST
    const launchTime = new Date(scheduledTime);
    launchTime.setHours(0, 1, 0, 0);

    // Add scheduled time to content overrides
    if (!content.platformOverrides) {
      content.platformOverrides = {};
    }

    content.platformOverrides.producthunt = {
      ...content.platformOverrides.producthunt,
      customFields: {
        ...content.platformOverrides.producthunt?.customFields,
        scheduledTime: launchTime
      }
    };

    // Submit as draft with schedule
    const result = await this.submit(content, profile);

    if (result.success && result.submissionId) {
      return result.submissionId;
    }

    throw new Error('Failed to schedule Product Hunt submission');
  }
}