/**
 * TikTok Platform Adapter
 * Supports TikTok profile scraping operations
 */

import { BasePlatformAdapter } from './base-platform-adapter';
import { PlatformAdapter, ContentField, ValidationResult } from '../types/platform.types';

export class TikTokAdapter extends BasePlatformAdapter implements PlatformAdapter {
  platformId = 'tiktok';
  platformName = 'TikTok';
  platformType = 'social-media' as const;

  capabilities = {
    supportsScheduling: false,
    supportsMedia: true,
    supportsThreads: false,
    requiresApproval: false,
  };

  /**
   * TikTok profiles are public, no authentication needed for scraping
   */
  async authenticate(credentials?: any): Promise<boolean> {
    // TikTok data is publicly accessible
    return true;
  }

  /**
   * Check if session is valid (always true for public profiles)
   */
  async validateSession(): Promise<boolean> {
    return true;
  }

  /**
   * Submit content to TikTok (not implemented - scraping only)
   */
  async submit(content: any): Promise<any> {
    throw new Error('TikTok submission not implemented - scraping only');
  }

  /**
   * Get required fields for TikTok scraping
   */
  getRequiredFields(): ContentField[] {
    return []; // No fields required for scraping
  }

  /**
   * Validate content for TikTok
   */
  validateContent(content: any): ValidationResult {
    const errors: string[] = [];

    if (!content.url && !content.username) {
      errors.push('Either url or username is required');
    }

    return {
      valid: errors.length === 0,
      errors: errors.map(err => ({ field: 'url', message: err, code: 'REQUIRED' })),
    };
  }

  /**
   * Transform content for TikTok
   */
  async transformContent(content: any): Promise<any> {
    // Extract username from URL if needed
    if (content.url && !content.username) {
      const match = content.url.match(/tiktok\.com\/@?([^/?]+)/);
      if (match) {
        content.username = match[1];
      }
    }

    return content;
  }
}
