/**
 * LinkedIn Platform Adapter
 * Handles submissions to LinkedIn platform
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

export class LinkedInAdapter extends BasePlatformAdapter {
  platformId = 'linkedin';
  platformName = 'LinkedIn';
  platformType: PlatformType = 'social-media';

  capabilities: PlatformCapabilities = {
    supportsScheduling: false,
    supportsMedia: true,
    supportsThreads: false,
    requiresApproval: false,
    maxContentLength: 3000,
    supportedMediaTypes: ['image/png', 'image/jpeg', 'image/gif', 'video/mp4'],
    rateLimits: {
      postsPerDay: 100
    }
  };

  /**
   * Get required fields for LinkedIn submission
   */
  getRequiredFields(): ContentField[] {
    return [
      {
        name: 'content',
        type: 'textarea',
        label: 'Post Content',
        required: true,
        maxLength: 3000
      },
      {
        name: 'visibility',
        type: 'select',
        label: 'Visibility',
        required: false,
        options: ['Public', 'Connections only']
      },
      {
        name: 'media',
        type: 'image',
        label: 'Media (optional)',
        required: false
      },
      {
        name: 'article',
        type: 'textarea',
        label: 'Article (optional)',
        required: false
      }
    ];
  }

  /**
   * Authenticate with LinkedIn
   */
  async authenticate(profile: Profile): Promise<boolean> {
    try {
      await this.initializeBrowser(profile);

      // Navigate to LinkedIn
      await this.page!.goto('https://www.linkedin.com', { waitUntil: 'networkidle' });

      // Check if already logged in
      const isLoggedIn = await this.page!.evaluate(() => {
        return document.querySelector('[data-control-name="nav.homepage"]') !== null ||
               document.querySelector('.share-box') !== null ||
               document.querySelector('[data-test-id="home-hero-sign-in-cta"]') === null;
      });

      if (isLoggedIn) {
        console.log('✅ Already authenticated with LinkedIn');

        // Save session
        const storageState = await this.context!.storageState();
        profile.sessionData = storageState;
        profile.status = 'active';

        return true;
      }

      // Navigate to login
      await this.page!.goto('https://www.linkedin.com/login', { waitUntil: 'networkidle' });

      console.log('🔐 Please complete LinkedIn login manually...');

      // Wait for manual login completion
      await this.page!.waitForSelector('.share-box, [data-control-name="nav.homepage"]', {
        timeout: 120000
      });

      // Save session after successful login
      const storageState = await this.context!.storageState();
      profile.sessionData = storageState;
      profile.status = 'active';

      console.log('✅ Successfully authenticated with LinkedIn');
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
   * Submit content to LinkedIn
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

      // Transform content for LinkedIn
      const transformed = await this.transformContent(content);
      const postContent = this.formatLinkedInContent(transformed);

      // Initialize browser with profile
      await this.initializeBrowser(profile);

      // Navigate to LinkedIn feed
      await this.page!.goto('https://www.linkedin.com/feed/', { waitUntil: 'networkidle' });

      // Check if logged in
      const shareBox = await this.page!.$('.share-box, [data-test-id="share-box"]');

      if (!shareBox) {
        throw new Error('Not authenticated - please login first');
      }

      // Check if this should be an article
      const isArticle = content.platformOverrides?.linkedin?.customFields?.article ||
                       postContent.length > 1300;

      if (isArticle) {
        const articleResult = await this.postArticle(transformed);
        return articleResult;
      }

      // Click on share box to open modal
      const shareButton = await this.page!.$(
        '.share-box__open, .share-box-feed-entry__trigger, button:has-text("Start a post")'
      );

      if (shareButton) {
        await shareButton.click();
        await this.page!.waitForTimeout(1500);
      }

      // Wait for modal to open
      await this.page!.waitForSelector('.ql-editor, [contenteditable="true"]', { timeout: 5000 });

      // Type post content
      const editor = await this.page!.$('.ql-editor, [contenteditable="true"]');
      if (editor) {
        await editor.click();
        await editor.type(postContent);
        await this.randomWait(1000, 2000);
      }

      // Add media if provided
      if (content.images && content.images.length > 0) {
        await this.attachLinkedInMedia(content.images);
      }

      // Add hashtags
      if (content.tags && content.tags.length > 0) {
        await this.addHashtags(content.tags);
      }

      // Set visibility
      await this.setVisibility(content.platformOverrides?.linkedin?.customFields?.visibility as string || 'Public');

      // Submit post
      const postButton = await this.page!.$(
        'button:has-text("Post"), button[data-control-name="share.post"]'
      );

      if (postButton) {
        const isDisabled = await postButton.evaluate(el => el.hasAttribute('disabled'));

        if (!isDisabled) {
          await postButton.click();
          await this.page!.waitForTimeout(3000);
        }
      }

      // Check for success
      const success = await this.page!.evaluate(() => {
        // Check if modal is closed
        const modal = document.querySelector('[role="dialog"]');
        return !modal || modal.getAttribute('aria-hidden') === 'true';
      });

      if (success) {
        // Update profile usage
        profile.usageCount++;
        profile.lastUsed = new Date();

        // Update rate limit
        const resetTime = new Date();
        resetTime.setDate(resetTime.getDate() + 1);
        this.updateRateLimit(profile, resetTime);

        console.log(`✅ Successfully posted to ${this.platformName}`);

        // Try to get post URL
        const postUrl = await this.getPostUrl();

        return {
          success: true,
          platformId: this.platformId,
          url: postUrl,
          timestamp: new Date(),
          response: {
            duration: Date.now() - startTime
          }
        };
      } else {
        throw new Error('Failed to post to LinkedIn');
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
   * Format content for LinkedIn
   */
  private formatLinkedInContent(content: Content): string {
    let post = '';

    // Use platform override if available
    if (content.platformOverrides?.linkedin?.customFields?.content) {
      post = content.platformOverrides.linkedin.customFields.content as string;
    } else {
      // Professional tone for LinkedIn
      post = `📢 ${content.title}\n\n`;

      // Add description
      if (content.description) {
        post += content.description + '\n\n';
      }

      // Add URL with call to action
      if (content.url) {
        post += `🔗 Learn more: ${content.url}\n\n`;
      }

      // Add professional hashtags
      if (content.tags && content.tags.length > 0) {
        const hashtags = content.tags
          .slice(0, 5)
          .map(tag => `#${tag.replace(/\s+/g, '')}`)
          .join(' ');

        post += hashtags;
      }
    }

    // Ensure within character limit
    if (post.length > 3000) {
      post = post.substring(0, 2997) + '...';
    }

    return post;
  }

  /**
   * Post an article to LinkedIn
   */
  private async postArticle(content: Content): Promise<SubmissionResult> {
    // Navigate to article creation
    await this.page!.goto('https://www.linkedin.com/article/new', { waitUntil: 'networkidle' });

    // Wait for article editor
    await this.page!.waitForSelector('[contenteditable="true"]', { timeout: 5000 });

    // Add title
    const titleInput = await this.page!.$('input[placeholder*="Title"], h1[contenteditable="true"]');
    if (titleInput) {
      await titleInput.type(content.title);
      await this.randomWait(500, 1000);
    }

    // Add article content
    const contentEditor = await this.page!.$('.article-editor__content [contenteditable="true"]');
    if (contentEditor) {
      // Format as article with sections
      let articleContent = content.description;

      // Add introduction
      if (content.platformOverrides?.linkedin?.customFields?.introduction) {
        articleContent = content.platformOverrides.linkedin.customFields.introduction + '\n\n' + articleContent;
      }

      // Add conclusion with CTA
      if (content.url) {
        articleContent += `\n\n---\n\nLearn more: ${content.url}`;
      }

      await contentEditor.type(articleContent);
      await this.randomWait(1000, 2000);
    }

    // Add cover image if available
    if (content.images && content.images.length > 0) {
      const coverButton = await this.page!.$('button:has-text("Add cover")');
      if (coverButton) {
        await coverButton.click();
        await this.randomWait(500, 1000);

        const fileInput = await this.page!.$('input[type="file"]');
        if (fileInput && content.images[0].path) {
          await fileInput.setInputFiles(content.images[0].path);
          await this.randomWait(2000, 3000);
        }
      }
    }

    // Publish article
    const publishButton = await this.page!.$('button:has-text("Publish")');
    if (publishButton) {
      await publishButton.click();
      await this.page!.waitForTimeout(3000);
    }

    return {
      success: true,
      platformId: this.platformId,
      timestamp: new Date(),
      response: {
        type: 'article'
      }
    };
  }

  /**
   * Attach media to LinkedIn post
   */
  private async attachLinkedInMedia(images: any[]): Promise<void> {
    // Click photo button
    const photoButton = await this.page!.$(
      'button[aria-label*="Add a photo"], button:has-text("Photo")'
    );

    if (photoButton) {
      await photoButton.click();
      await this.randomWait(500, 1000);

      const fileInput = await this.page!.$('input[type="file"]');

      if (fileInput && images[0].path) {
        const imagePaths = images
          .filter(img => img.path)
          .map(img => img.path!)
          .slice(0, 9); // LinkedIn allows up to 9 images

        await fileInput.setInputFiles(imagePaths);
        await this.randomWait(2000, 3000);
      }
    }
  }

  /**
   * Add hashtags to post
   */
  private async addHashtags(tags: string[]): Promise<void> {
    const hashtagButton = await this.page!.$('button[aria-label*="Add hashtag"]');

    if (hashtagButton) {
      await hashtagButton.click();
      await this.randomWait(300, 500);

      for (const tag of tags.slice(0, 5)) {
        const hashtagInput = await this.page!.$('input[placeholder*="hashtag"]');
        if (hashtagInput) {
          await hashtagInput.type(tag);
          await this.page!.keyboard.press('Enter');
          await this.randomWait(300, 500);
        }
      }
    }
  }

  /**
   * Set post visibility
   */
  private async setVisibility(visibility: string): Promise<void> {
    const visibilityButton = await this.page!.$(
      'button[aria-label*="visibility"], button:has-text("Anyone")'
    );

    if (visibilityButton && visibility !== 'Public') {
      await visibilityButton.click();
      await this.randomWait(300, 500);

      const option = await this.page!.$(`button:has-text("${visibility}")`);
      if (option) {
        await option.click();
        await this.randomWait(300, 500);
      }
    }
  }

  /**
   * Try to get post URL after posting
   */
  private async getPostUrl(): Promise<string | undefined> {
    try {
      // Navigate to recent activity
      await this.page!.goto('https://www.linkedin.com/in/me/recent-activity/', {
        waitUntil: 'networkidle'
      });

      // Get latest post URL
      const latestPost = await this.page!.$(
        '.feed-shared-update-v2:first-child a[href*="/activity/"]'
      );

      if (latestPost) {
        const href = await latestPost.getAttribute('href');
        if (href) {
          return href.startsWith('http') ? href : `https://www.linkedin.com${href}`;
        }
      }
    } catch (error) {
      console.error('Could not get post URL:', error);
    }

    return undefined;
  }
}