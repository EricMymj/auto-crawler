/**
 * Hot100.ai Multi-Profile Automation Script
 * Enhanced version with profile management support
 */

import { BrowserContext, Page } from 'playwright';
import * as path from 'path';
import { ProfileManager } from './services/profile-manager';
import { BrowserContextFactory, BrowserContextOptions } from './services/browser-context-factory';
import { Profile, ProfileRotationStrategy, ProjectData } from './types/profile.types';

export interface MultiProfileConfig {
  masterPassword: string;
  rotationStrategy: ProfileRotationStrategy;
  browserOptions?: BrowserContextOptions;
  maxConcurrent?: number;
  retryOnFailure?: boolean;
  saveSessionAfterEach?: boolean;
}

export class Hot100AIMultiProfileSubmitter {
  private profileManager: ProfileManager;
  private contextFactory: BrowserContextFactory;
  private config: MultiProfileConfig;
  private activeSubmissions: Map<string, Promise<boolean>> = new Map();

  constructor(config: MultiProfileConfig) {
    this.config = config;
    this.profileManager = new ProfileManager();
    this.contextFactory = new BrowserContextFactory(this.profileManager);
  }

  /**
   * Initialize the multi-profile submitter
   */
  async initialize(): Promise<void> {
    await this.profileManager.initialize(this.config.masterPassword);
    console.log('Multi-profile submitter initialized');

    const stats = this.profileManager.getStatistics();
    console.log(`Loaded ${stats.total} profiles:`);
    console.log(`  - Google: ${stats.byPlatform.google || 0}`);
    console.log(`  - X: ${stats.byPlatform.x || 0}`);
    console.log(`  - Active: ${stats.byStatus.active || 0}`);
    console.log(`  - With sessions: ${stats.withSessions}`);
  }

  /**
   * Submit a project using the next available profile
   */
  async submitProject(projectData: ProjectData): Promise<boolean> {
    // Get next profile based on rotation strategy
    const profile = await this.profileManager.getNextProfile(
      this.config.rotationStrategy,
      'google' // Hot100.ai uses Google OAuth
    );

    if (!profile) {
      console.error('No available profiles for submission');
      return false;
    }

    console.log(`Using profile: ${profile.metadata.name} (${profile.metadata.id})`);

    try {
      // Check concurrent submission limit
      if (this.config.maxConcurrent) {
        while (this.activeSubmissions.size >= this.config.maxConcurrent) {
          // Wait for a submission to complete
          await Promise.race(Array.from(this.activeSubmissions.values()));
        }
      }

      // Start submission
      const submissionPromise = this.submitWithProfile(profile, projectData);
      this.activeSubmissions.set(profile.metadata.id, submissionPromise);

      const result = await submissionPromise;

      // Clean up
      this.activeSubmissions.delete(profile.metadata.id);

      return result;
    } catch (error) {
      console.error(`Submission failed with profile ${profile.metadata.name}:`, error);

      // Mark profile as having issues if authentication failed
      if (error instanceof Error && error.message.includes('auth')) {
        await this.profileManager.setProfileStatus(profile.metadata.id, 'inactive');
      }

      // Retry with different profile if configured
      if (this.config.retryOnFailure) {
        console.log('Retrying with different profile...');
        return await this.submitProject(projectData);
      }

      return false;
    }
  }

  /**
   * Submit a project with a specific profile
   */
  private async submitWithProfile(
    profile: Profile,
    projectData: ProjectData
  ): Promise<boolean> {
    let context: BrowserContext | null = null;
    let page: Page | null = null;

    try {
      // Create or get existing context for profile
      context = this.contextFactory.getContext(profile.metadata.id) ||
                await this.contextFactory.createContext(profile, this.config.browserOptions);

      page = await context.newPage();

      // Navigate to Hot100.ai
      await page.goto('https://www.hot100.ai');

      // Check if already logged in
      const isLoggedIn = await this.checkLoginStatus(page);

      if (!isLoggedIn) {
        console.log(`Profile ${profile.metadata.name} needs authentication`);

        // Perform authentication
        const authSuccess = await this.contextFactory.handleAuthentication(
          page,
          profile,
          'google'
        );

        if (!authSuccess) {
          throw new Error('Authentication failed');
        }

        // Save session after successful login
        if (this.config.saveSessionAfterEach) {
          await this.contextFactory.saveSession(profile.metadata.id);
        }
      }

      // Navigate to submit page
      await page.goto('https://www.hot100.ai/submit');
      await page.waitForLoadState('networkidle');

      // Fill and submit the form
      await this.fillSubmissionForm(page, projectData);

      // Submit the form
      await this.submitForm(page);

      console.log(`✅ Project "${projectData.title}" submitted successfully with profile ${profile.metadata.name}`);

      // Save session after successful submission
      if (this.config.saveSessionAfterEach) {
        await this.contextFactory.saveSession(profile.metadata.id);
      }

      return true;
    } catch (error) {
      console.error(`Error during submission with profile ${profile.metadata.name}:`, error);
      return false;
    } finally {
      if (page) {
        await page.close();
      }

      // Optionally keep context open for reuse
      if (!this.config.saveSessionAfterEach && context) {
        // Context remains open for future use
      }
    }
  }

  /**
   * Check if user is logged in
   */
  private async checkLoginStatus(page: Page): Promise<boolean> {
    try {
      const signInButton = await page.$('button:has-text("SIGN IN")');
      return !signInButton;
    } catch {
      return false;
    }
  }

  /**
   * Fill the submission form
   */
  private async fillSubmissionForm(page: Page, data: ProjectData): Promise<void> {
    // Title
    if (data.title) {
      await page.fill('input[name="title"], input[placeholder*="title" i]', data.title);
    }

    // Description
    if (data.description) {
      await page.fill(
        'textarea[name="description"], textarea[placeholder*="description" i]',
        data.description
      );
    }

    // URL
    if (data.url) {
      await page.fill(
        'input[name="url"], input[type="url"], input[placeholder*="url" i]',
        data.url
      );
    }

    // Thumbnail
    if (data.thumbnailPath) {
      const fileInput = await page.$('input[type="file"]');
      if (fileInput) {
        await fileInput.setInputFiles(data.thumbnailPath);
      }
    }

    // Category
    if (data.category) {
      const categorySelect = await page.$('select[name="category"]');
      if (categorySelect) {
        await categorySelect.selectOption(data.category);
      }
    }

    // Tags
    if (data.tags && data.tags.length > 0) {
      const tagInput = await page.$('input[name="tags"], input[placeholder*="tag" i]');
      if (tagInput) {
        for (const tag of data.tags) {
          await tagInput.fill(tag);
          await page.keyboard.press('Enter');
          await page.waitForTimeout(200);
        }
      }
    }

    // Open source checkbox
    if (data.isOpenSource) {
      const checkbox = await page.$('input[type="checkbox"][name="opensource"]');
      if (checkbox) {
        await checkbox.check();
      }
    }
  }

  /**
   * Submit the form
   */
  private async submitForm(page: Page): Promise<void> {
    // Look for preview button first
    const previewButton = await page.$('button:has-text("Preview")');

    if (previewButton) {
      await previewButton.click();
      await page.waitForTimeout(2000);

      // Confirm submission
      await page.click('button:has-text("Submit")');
    } else {
      // Direct submission
      await page.click('button[type="submit"]');
    }

    // Wait for success indication
    try {
      await page.waitForSelector('.success-message', {
        state: 'visible',
        timeout: 10000
      });
    } catch {
      // Check for redirect or other success indicators
      await page.waitForTimeout(3000);
    }
  }

  /**
   * Bulk submit multiple projects
   */
  async bulkSubmit(projects: ProjectData[]): Promise<Map<string, boolean>> {
    const results = new Map<string, boolean>();

    console.log(`Starting bulk submission of ${projects.length} projects`);

    // Process projects based on concurrency limit
    const maxConcurrent = this.config.maxConcurrent || 1;
    const chunks: ProjectData[][] = [];

    for (let i = 0; i < projects.length; i += maxConcurrent) {
      chunks.push(projects.slice(i, i + maxConcurrent));
    }

    for (const chunk of chunks) {
      const promises = chunk.map(project =>
        this.submitProject(project).then(success => {
          results.set(project.title, success);
          return success;
        })
      );

      await Promise.all(promises);
    }

    // Print summary
    const successful = Array.from(results.values()).filter(v => v).length;
    console.log(`\nBulk submission complete:`);
    console.log(`  ✅ Successful: ${successful}`);
    console.log(`  ❌ Failed: ${projects.length - successful}`);

    return results;
  }

  /**
   * Submit with specific profile
   */
  async submitWithSpecificProfile(
    profileId: string,
    projectData: ProjectData
  ): Promise<boolean> {
    const profile = await this.profileManager.getProfile(profileId);

    if (!profile) {
      console.error(`Profile ${profileId} not found`);
      return false;
    }

    if (profile.metadata.status !== 'active') {
      console.warn(`Profile ${profile.metadata.name} is ${profile.metadata.status}`);
    }

    return await this.submitWithProfile(profile, projectData);
  }

  /**
   * Get profile statistics
   */
  getStatistics() {
    return this.profileManager.getStatistics();
  }

  /**
   * Clean up expired sessions
   */
  async cleanupSessions(): Promise<number> {
    return await this.profileManager.cleanupExpiredSessions();
  }

  /**
   * Validate all profiles
   */
  async validateProfiles(): Promise<Map<string, boolean>> {
    console.log('Validating all profiles...');

    return await this.profileManager.validateProfiles(async (profile) => {
      try {
        const context = await this.contextFactory.createContext(profile, {
          headless: true
        });

        const page = await context.newPage();
        await page.goto('https://www.hot100.ai');

        const isLoggedIn = await this.checkLoginStatus(page);

        if (!isLoggedIn) {
          const authSuccess = await this.contextFactory.handleAuthentication(
            page,
            profile,
            'google'
          );

          await page.close();
          await context.close();

          return authSuccess;
        }

        await page.close();
        await context.close();

        return true;
      } catch {
        return false;
      }
    });
  }

  /**
   * Close all contexts and clean up
   */
  async close(): Promise<void> {
    // Save all active sessions
    for (const profileId of this.profileManager.getAllProfiles().map(p => p.metadata.id)) {
      if (this.profileManager.isProfileActive(profileId)) {
        await this.contextFactory.saveSession(profileId);
      }
    }

    // Close all browser contexts
    await this.contextFactory.closeAll();

    console.log('Multi-profile submitter closed');
  }
}

// Example usage
async function main() {
  const config: MultiProfileConfig = {
    masterPassword: process.env.VAULT_PASSWORD || 'your-secure-master-password',
    rotationStrategy: {
      type: 'round-robin',
      cooldownMinutes: 30,
      maxRequestsPerProfile: 10
    },
    browserOptions: {
      headless: false,
      slowMo: 100
    },
    maxConcurrent: 3,
    retryOnFailure: true,
    saveSessionAfterEach: true
  };

  const submitter = new Hot100AIMultiProfileSubmitter(config);

  try {
    await submitter.initialize();

    // Example: Submit multiple projects with automatic profile rotation
    const projects: ProjectData[] = [
      {
        title: 'AI Code Assistant',
        description: 'An intelligent code completion tool powered by GPT-4',
        url: 'https://example.com/ai-assistant',
        tags: ['ai', 'developer-tools', 'productivity'],
        category: 'AI Tools'
      },
      {
        title: 'Smart Task Manager',
        description: 'AI-powered task prioritization and scheduling',
        url: 'https://example.com/task-manager',
        tags: ['productivity', 'ai', 'organization'],
        category: 'Productivity'
      }
    ];

    // Bulk submit projects
    const results = await submitter.bulkSubmit(projects);

    // Print detailed results
    results.forEach((success, title) => {
      console.log(`${success ? '✅' : '❌'} ${title}`);
    });

    // Validate all profiles
    const validationResults = await submitter.validateProfiles();
    console.log('\nProfile validation results:');
    validationResults.forEach((valid, profileId) => {
      console.log(`  ${valid ? '✅' : '❌'} Profile ${profileId}`);
    });

    // Clean up expired sessions
    const cleaned = await submitter.cleanupSessions();
    console.log(`\nCleaned up ${cleaned} expired sessions`);

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await submitter.close();
  }
}

// Run if executed directly
if (require.main === module) {
  main().catch(console.error);
}

export { ProjectData, ProfileRotationStrategy };