/**
 * Base Platform Adapter
 * Abstract class that all platform adapters must extend
 */

import {
  PlatformAdapter,
  PlatformCapabilities,
  PlatformType,
  Content,
  TransformedContent,
  ValidationResult,
  SubmissionResult,
  ContentField,
  Profile,
  ValidationError,
  ValidationWarning
} from '../types/platform.types';
import { Browser, BrowserContext, Page } from 'playwright';
import * as fs from 'fs/promises';
import * as path from 'path';

export abstract class BasePlatformAdapter implements PlatformAdapter {
  abstract platformId: string;
  abstract platformName: string;
  abstract platformType: PlatformType;
  abstract capabilities: PlatformCapabilities;

  protected browser?: Browser;
  protected context?: BrowserContext;
  protected page?: Page;

  constructor() {}

  /**
   * Initialize browser context with profile
   */
  protected async initializeBrowser(profile: Profile): Promise<void> {
    const profilePath = path.join(
      process.cwd(),
      'browser-profiles',
      `${profile.platform}-${profile.id}`
    );

    // Ensure profile directory exists
    await fs.mkdir(profilePath, { recursive: true });

    const { chromium } = await import('playwright');

    this.browser = await chromium.launch({
      headless: process.env.BROWSER_HEADLESS === 'true',
      slowMo: parseInt(process.env.BROWSER_SLOWMO || '0')
    });

    // Load saved session if available
    if (profile.sessionData) {
      this.context = await this.browser.newContext({
        storageState: profile.sessionData,
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        viewport: { width: 1280, height: 720 }
      });
    } else {
      this.context = await this.browser.newContext({
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36',
        viewport: { width: 1280, height: 720 }
      });
    }

    this.page = await this.context.newPage();
  }

  /**
   * Close browser resources
   */
  protected async closeBrowser(): Promise<void> {
    if (this.page) await this.page.close();
    if (this.context) await this.context.close();
    if (this.browser) await this.browser.close();
  }

  /**
   * Default authentication - platforms should override
   */
  async authenticate(_profile: Profile): Promise<boolean> {
    throw new Error(`Authentication not implemented for ${this.platformName}`);
  }

  /**
   * Default session validation
   */
  async validateSession(profile: Profile): Promise<boolean> {
    if (!profile.sessionData) return false;

    try {
      await this.initializeBrowser(profile);
      // Platform-specific validation should be implemented in subclasses
      return true;
    } catch (error) {
      console.error(`Session validation failed for ${this.platformName}:`, error);
      return false;
    } finally {
      await this.closeBrowser();
    }
  }

  /**
   * Transform content for platform requirements
   */
  async transformContent(content: Content): Promise<TransformedContent> {
    const transformed: TransformedContent = {
      ...content,
      platformId: this.platformId,
      transformedAt: new Date(),
      transformations: []
    };

    // Apply platform overrides if available
    if (content.platformOverrides?.[this.platformId]) {
      const overrides = content.platformOverrides[this.platformId];
      transformed.title = overrides.title || content.title;
      transformed.description = overrides.description || content.description;

      // Merge custom fields
      if (overrides.customFields) {
        Object.assign(transformed, overrides.customFields);
      }

      transformed.transformations.push('applied-platform-overrides');
    }

    // Apply character limits if specified
    if (this.capabilities.maxContentLength) {
      if (transformed.description.length > this.capabilities.maxContentLength) {
        transformed.description = transformed.description.substring(0, this.capabilities.maxContentLength - 3) + '...';
        transformed.transformations.push('truncated-description');
      }
    }

    return transformed;
  }

  /**
   * Basic content validation
   */
  validateContent(content: Content): ValidationResult {
    const errors: ValidationError[] = [];
    const warnings: ValidationWarning[] = [];
    const requiredFields = this.getRequiredFields();

    // Check required fields
    for (const field of requiredFields) {
      if (field.required) {
        const value = (content as any)[field.name];
        if (!value || (typeof value === 'string' && value.trim() === '')) {
          errors.push({
            field: field.name,
            message: `${field.label} is required`,
            code: 'REQUIRED_FIELD_MISSING'
          });
        }
      }

      // Check max length
      if (field.maxLength) {
        const value = (content as any)[field.name];
        if (value && typeof value === 'string' && value.length > field.maxLength) {
          errors.push({
            field: field.name,
            message: `${field.label} exceeds maximum length of ${field.maxLength}`,
            code: 'MAX_LENGTH_EXCEEDED'
          });
        }
      }

      // Run custom validation if provided
      if (field.validation) {
        const value = (content as any)[field.name];
        if (value && !field.validation(value)) {
          errors.push({
            field: field.name,
            message: `${field.label} validation failed`,
            code: 'CUSTOM_VALIDATION_FAILED'
          });
        }
      }
    }

    // Check media requirements
    if (content.images && content.images.length > 0) {
      if (!this.capabilities.supportsMedia) {
        errors.push({
          field: 'images',
          message: `${this.platformName} does not support images`,
          code: 'MEDIA_NOT_SUPPORTED'
        });
      } else if (this.capabilities.supportedMediaTypes) {
        for (const image of content.images) {
          if (!this.capabilities.supportedMediaTypes.includes(image.mimeType)) {
            errors.push({
              field: 'images',
              message: `Image type ${image.mimeType} not supported`,
              code: 'UNSUPPORTED_MEDIA_TYPE'
            });
          }
        }
      }
    }

    // Add warnings for optional optimizations
    if (!content.tags || content.tags.length === 0) {
      warnings.push({
        field: 'tags',
        message: 'Adding tags can improve discoverability',
        suggestion: 'Consider adding relevant tags'
      });
    }

    return {
      valid: errors.length === 0,
      errors: errors.length > 0 ? errors : undefined,
      warnings: warnings.length > 0 ? warnings : undefined
    };
  }

  /**
   * Abstract method - must be implemented by each platform
   */
  abstract submit(content: Content, profile: Profile): Promise<SubmissionResult>;

  /**
   * Abstract method - must be implemented by each platform
   */
  abstract getRequiredFields(): ContentField[];

  /**
   * Helper method to wait with randomization
   */
  protected async randomWait(min: number = 1000, max: number = 3000): Promise<void> {
    const delay = Math.floor(Math.random() * (max - min + 1)) + min;
    await new Promise(resolve => setTimeout(resolve, delay));
  }

  /**
   * Helper method to check rate limits
   */
  protected async checkRateLimit(profile: Profile): Promise<boolean> {
    if (!this.capabilities.rateLimits) return true;

    const now = new Date();

    // Check if rate limit has reset
    if (profile.rateLimitReset && profile.rateLimitReset > now) {
      console.log(`Rate limit in effect until ${profile.rateLimitReset}`);
      return false;
    }

    // Additional rate limit checks can be implemented here
    return true;
  }

  /**
   * Helper method to update rate limit info
   */
  protected updateRateLimit(profile: Profile, resetTime?: Date): void {
    if (resetTime) {
      profile.rateLimitReset = resetTime;
    } else if (this.capabilities.rateLimits?.postsPerHour) {
      // Default to 1 hour reset
      const reset = new Date();
      reset.setHours(reset.getHours() + 1);
      profile.rateLimitReset = reset;
    }
  }
}