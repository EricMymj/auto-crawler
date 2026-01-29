/**
 * Twitter/X Platform Adapter
 * Handles submissions to Twitter/X platform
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

export class TwitterAdapter extends BasePlatformAdapter {
  platformId = 'twitter';
  platformName = 'X (Twitter)';
  platformType: PlatformType = 'social-media';

  capabilities: PlatformCapabilities = {
    supportsScheduling: false,
    supportsMedia: true,
    supportsThreads: true,
    requiresApproval: false,
    maxContentLength: 280,
    supportedMediaTypes: ['image/png', 'image/jpeg', 'image/gif', 'video/mp4'],
    rateLimits: {
      postsPerHour: 50,
      postsPerDay: 300
    }
  };

  /**
   * Get required fields for Twitter submission
   */
  getRequiredFields(): ContentField[] {
    return [
      {
        name: 'content',
        type: 'textarea',
        label: 'Tweet Content',
        required: true,
        maxLength: 280
      },
      {
        name: 'media',
        type: 'image',
        label: 'Media (optional)',
        required: false
      },
      {
        name: 'thread',
        type: 'textarea',
        label: 'Thread (optional)',
        required: false
      }
    ];
  }

  /**
   * Authenticate with Twitter
   */
  async authenticate(profile: Profile): Promise<boolean> {
    try {
      await this.initializeBrowser(profile);

      // Navigate to Twitter
      await this.page!.goto('https://twitter.com', { waitUntil: 'networkidle' });

      // Check if already logged in
      const isLoggedIn = await this.page!.evaluate(() => {
        return document.querySelector('[data-testid="SideNav_NewTweet_Button"]') !== null ||
               document.querySelector('[aria-label="Compose Tweet"]') !== null ||
               document.querySelector('[href="/compose/tweet"]') !== null;
      });

      if (isLoggedIn) {
        console.log('✅ Already authenticated with Twitter');

        // Save session
        const storageState = await this.context!.storageState();
        profile.sessionData = storageState;
        profile.status = 'active';

        return true;
      }

      // Navigate to login
      await this.page!.goto('https://twitter.com/login', { waitUntil: 'networkidle' });

      console.log('🔐 Please complete Twitter login manually...');

      // Wait for manual login completion
      await this.page!.waitForSelector('[data-testid="SideNav_NewTweet_Button"], [aria-label="Compose Tweet"]', {
        timeout: 120000
      });

      // Save session after successful login
      const storageState = await this.context!.storageState();
      profile.sessionData = storageState;
      profile.status = 'active';

      console.log('✅ Successfully authenticated with Twitter');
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
   * Submit content to Twitter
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

      // Transform content for Twitter
      const transformed = await this.transformContent(content);
      const tweetContent = this.formatTweetContent(transformed);

      // Initialize browser with profile
      await this.initializeBrowser(profile);

      // Navigate to Twitter home
      await this.page!.goto('https://twitter.com/home', { waitUntil: 'networkidle' });

      // Check if logged in
      const composeButton = await this.page!.$(
        '[data-testid="SideNav_NewTweet_Button"], [aria-label="Compose Tweet"]'
      );

      if (!composeButton) {
        throw new Error('Not authenticated - please login first');
      }

      // Check if this should be a thread
      const isThread = content.platformOverrides?.twitter?.customFields?.thread ||
                      tweetContent.length > 280;

      if (isThread) {
        const threadResult = await this.postThread(tweetContent, content.images);
        return threadResult;
      }

      // Click compose button
      await composeButton.click();
      await this.page!.waitForTimeout(1000);

      // Wait for compose modal
      await this.page!.waitForSelector('[data-testid="tweetTextarea_0"]', { timeout: 5000 });

      // Type tweet content
      const tweetTextarea = await this.page!.$('[data-testid="tweetTextarea_0"]');
      if (tweetTextarea) {
        await tweetTextarea.type(tweetContent);
        await this.randomWait(500, 1000);
      }

      // Add media if provided
      if (content.images && content.images.length > 0) {
        await this.attachMedia(content.images);
      }

      // Submit tweet
      const tweetButton = await this.page!.$(
        '[data-testid="tweetButtonInline"], [data-testid="tweetButton"]'
      );

      if (tweetButton) {
        await tweetButton.click();
        await this.page!.waitForTimeout(3000);
      }

      // Check for success
      const success = await this.page!.evaluate(() => {
        // Check if compose modal is closed
        const modal = document.querySelector('[role="dialog"]');
        return !modal || modal.getAttribute('aria-hidden') === 'true';
      });

      if (success) {
        // Update profile usage
        profile.usageCount++;
        profile.lastUsed = new Date();

        // Update rate limit
        const resetTime = new Date();
        resetTime.setHours(resetTime.getHours() + 1);
        this.updateRateLimit(profile, resetTime);

        console.log(`✅ Successfully posted to ${this.platformName}`);

        // Try to get tweet URL
        const tweetUrl = await this.getTweetUrl();

        return {
          success: true,
          platformId: this.platformId,
          url: tweetUrl,
          timestamp: new Date(),
          response: {
            duration: Date.now() - startTime
          }
        };
      } else {
        throw new Error('Failed to post tweet');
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
   * Format content for Twitter
   */
  private formatTweetContent(content: Content): string {
    let tweet = '';

    // Use platform override if available
    if (content.platformOverrides?.twitter?.customFields?.content) {
      tweet = content.platformOverrides.twitter.customFields.content as string;
    } else {
      // Build tweet from content
      tweet = content.title;

      // Add description if fits
      if (content.description && (tweet.length + content.description.length + 2) <= 280) {
        tweet += '\n\n' + content.description;
      }

      // Add URL if available
      if (content.url && (tweet.length + content.url.length + 2) <= 280) {
        tweet += '\n\n' + content.url;
      }

      // Add hashtags
      if (content.tags && content.tags.length > 0) {
        const hashtags = content.tags
          .slice(0, 3)
          .map(tag => `#${tag.replace(/\s+/g, '')}`)
          .join(' ');

        if ((tweet.length + hashtags.length + 2) <= 280) {
          tweet += '\n\n' + hashtags;
        }
      }
    }

    // Ensure within character limit
    if (tweet.length > 280) {
      tweet = tweet.substring(0, 277) + '...';
    }

    return tweet;
  }

  /**
   * Post a thread
   */
  private async postThread(content: string, images?: any[]): Promise<SubmissionResult> {
    // Split content into thread parts
    const threadParts = this.splitIntoThread(content);

    // Click compose button
    const composeButton = await this.page!.$(
      '[data-testid="SideNav_NewTweet_Button"], [aria-label="Compose Tweet"]'
    );

    if (!composeButton) {
      throw new Error('Compose button not found');
    }

    await composeButton.click();
    await this.page!.waitForTimeout(1000);

    // Post first tweet
    const tweetTextarea = await this.page!.$('[data-testid="tweetTextarea_0"]');
    if (tweetTextarea) {
      await tweetTextarea.type(threadParts[0]);
      await this.randomWait(500, 1000);
    }

    // Add media to first tweet if provided
    if (images && images.length > 0) {
      await this.attachMedia(images);
    }

    // Add remaining thread parts
    for (let i = 1; i < threadParts.length; i++) {
      // Click "Add another Tweet" button
      const addButton = await this.page!.$('[aria-label="Add Tweet"]');
      if (addButton) {
        await addButton.click();
        await this.randomWait(500, 1000);

        // Type in new tweet area
        const nextTextarea = await this.page!.$(`[data-testid="tweetTextarea_${i}"]`);
        if (nextTextarea) {
          await nextTextarea.type(threadParts[i]);
          await this.randomWait(500, 1000);
        }
      }
    }

    // Submit thread
    const tweetAllButton = await this.page!.$(
      '[data-testid="tweetButtonInline"]:has-text("Tweet all")'
    );

    if (tweetAllButton) {
      await tweetAllButton.click();
      await this.page!.waitForTimeout(5000);
    }

    return {
      success: true,
      platformId: this.platformId,
      timestamp: new Date(),
      response: {
        threadParts: threadParts.length
      }
    };
  }

  /**
   * Split content into thread parts
   */
  private splitIntoThread(content: string): string[] {
    const parts: string[] = [];
    const maxLength = 280;
    const threadIndicator = ' (1/X)';

    // Simple split by sentences or at 280 chars
    const sentences = content.split(/(?<=[.!?])\s+/);
    let currentPart = '';

    for (const sentence of sentences) {
      if ((currentPart + sentence).length <= maxLength - threadIndicator.length) {
        currentPart += (currentPart ? ' ' : '') + sentence;
      } else {
        if (currentPart) {
          parts.push(currentPart);
        }
        currentPart = sentence;
      }
    }

    if (currentPart) {
      parts.push(currentPart);
    }

    // Add thread indicators
    return parts.map((part, i) => `${part} (${i + 1}/${parts.length})`);
  }

  /**
   * Attach media to tweet
   */
  private async attachMedia(images: any[]): Promise<void> {
    const mediaButton = await this.page!.$('[data-testid="fileInput"]');

    if (mediaButton && images[0].path) {
      const imagePaths = images
        .filter(img => img.path)
        .map(img => img.path!)
        .slice(0, 4); // Twitter allows up to 4 images

      await mediaButton.setInputFiles(imagePaths);
      await this.randomWait(2000, 3000);
    }
  }

  /**
   * Try to get tweet URL after posting
   */
  private async getTweetUrl(): Promise<string | undefined> {
    try {
      // Navigate to profile
      await this.page!.goto('https://twitter.com/compose/tweet', { waitUntil: 'networkidle' });

      // Get latest tweet URL
      const latestTweet = await this.page!.$('article[data-testid="tweet"]:first-child a[href*="/status/"]');

      if (latestTweet) {
        const href = await latestTweet.getAttribute('href');
        if (href) {
          return `https://twitter.com${href}`;
        }
      }
    } catch (error) {
      console.error('Could not get tweet URL:', error);
    }

    return undefined;
  }
}