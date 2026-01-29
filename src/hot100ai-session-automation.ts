/**
 * Hot100.ai Session-based Automation (No Password Storage)
 * Uses browser profiles with saved sessions
 */

import { BrowserContext, Page } from 'playwright';
import { SessionProfileManager } from './services/session-profile-manager';
import { BrowserProfile } from './types/profile-session.types';
import { ProjectData } from './types/profile.types';

export interface SessionAutomationConfig {
  profilesDir?: string;
  headless?: boolean;
  rotationType?: 'round-robin' | 'random' | 'least-used';
  maxConcurrent?: number;
  checkHealthBeforeUse?: boolean;
}

export class Hot100AISessionAutomation {
  private profileManager: SessionProfileManager;
  private config: SessionAutomationConfig;
  private rotationIndex: number = 0;
  private activeSubmissions: Map<string, Promise<boolean>> = new Map();

  constructor(config: SessionAutomationConfig = {}) {
    this.config = {
      headless: false,
      rotationType: 'round-robin',
      maxConcurrent: 3,
      checkHealthBeforeUse: true,
      ...config
    };

    this.profileManager = new SessionProfileManager(config.profilesDir);
  }

  /**
   * Initialize automation
   */
  async initialize(): Promise<void> {
    await this.profileManager.initialize();

    const stats = this.profileManager.getStatistics();
    console.log(`\n📊 Profile Statistics:`);
    console.log(`   Total profiles: ${stats.total}`);
    console.log(`   Active: ${stats.active}`);
    console.log(`   Needs login: ${stats.needsLogin}`);

    if (stats.needsLogin > 0) {
      console.log(`\n⚠️  ${stats.needsLogin} profile(s) need login. Run 'npm run profiles:login' to set them up.`);
    }
  }

  /**
   * Submit project with automatic profile selection
   */
  async submitProject(projectData: ProjectData): Promise<boolean> {
    // Get next available profile
    const profile = await this.getNextProfile();

    if (!profile) {
      console.error('❌ No active profiles available. Please set up profiles first.');
      return false;
    }

    console.log(`\n🔄 Using profile: ${profile.profileInfo.name} (${profile.profileInfo.email || 'unknown'})`);

    // Check concurrency limit
    if (this.config.maxConcurrent) {
      while (this.activeSubmissions.size >= this.config.maxConcurrent) {
        await Promise.race(Array.from(this.activeSubmissions.values()));
      }
    }

    // Start submission
    const submissionPromise = this.submitWithProfile(profile, projectData);
    this.activeSubmissions.set(profile.profileInfo.id, submissionPromise);

    try {
      const result = await submissionPromise;
      return result;
    } finally {
      this.activeSubmissions.delete(profile.profileInfo.id);
    }
  }

  /**
   * Get next profile based on rotation strategy
   */
  private async getNextProfile(): Promise<BrowserProfile | null> {
    let profiles = this.profileManager.getActiveProfiles()
      .filter(p => p.profileInfo.platform === 'google'); // Hot100.ai uses Google

    if (profiles.length === 0) {
      return null;
    }

    // Check health if configured
    if (this.config.checkHealthBeforeUse) {
      const healthyProfiles: BrowserProfile[] = [];

      for (const profile of profiles) {
        const health = await this.profileManager.checkProfileHealth(profile.profileInfo.id);
        if (health.isHealthy && health.authStatus === 'authenticated') {
          healthyProfiles.push(profile);
        } else {
          console.log(`⚠️  Profile ${profile.profileInfo.name} needs re-login`);
        }
      }

      profiles = healthyProfiles;
    }

    if (profiles.length === 0) {
      return null;
    }

    // Select based on rotation type
    switch (this.config.rotationType) {
      case 'random':
        return profiles[Math.floor(Math.random() * profiles.length)];

      case 'least-used':
        return profiles.sort((a, b) =>
          a.profileInfo.usageCount - b.profileInfo.usageCount
        )[0];

      case 'round-robin':
      default:
        const profile = profiles[this.rotationIndex % profiles.length];
        this.rotationIndex++;
        return profile;
    }
  }

  /**
   * Submit with specific profile
   */
  private async submitWithProfile(
    profile: BrowserProfile,
    projectData: ProjectData
  ): Promise<boolean> {
    let context: BrowserContext | null = null;
    let page: Page | null = null;

    try {
      // Open profile context
      context = await this.profileManager.openProfile(
        profile.profileInfo.id,
        'chromium',
        { headless: this.config.headless }
      );

      page = await context.newPage();

      // Navigate to Hot100.ai
      await page.goto('https://www.hot100.ai');

      // Check if logged in
      const isLoggedIn = await this.checkLoginStatus(page);

      if (!isLoggedIn) {
        console.error(`❌ Profile ${profile.profileInfo.name} is not logged in`);
        await this.profileManager.updateProfile(profile.profileInfo.id, {
          status: 'needs_login'
        });
        return false;
      }

      // Navigate to submit page
      await page.goto('https://www.hot100.ai/submit');
      await page.waitForLoadState('networkidle');

      // Fill and submit form
      await this.fillSubmissionForm(page, projectData);
      await this.submitForm(page);

      console.log(`✅ Successfully submitted "${projectData.title}"`);

      return true;
    } catch (error) {
      console.error(`❌ Submission failed:`, error);
      return false;
    } finally {
      if (page) {
        await page.close();
      }

      // Keep context open for reuse (managed by profile manager)
    }
  }

  /**
   * Check login status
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
   * Fill submission form
   */
  private async fillSubmissionForm(page: Page, data: ProjectData): Promise<void> {
    // Title
    if (data.title) {
      const titleInput = await page.$('input[name="title"], input[placeholder*="title" i]');
      if (titleInput) {
        await titleInput.fill(data.title);
      }
    }

    // Description
    if (data.description) {
      const descInput = await page.$('textarea[name="description"], textarea[placeholder*="description" i]');
      if (descInput) {
        await descInput.fill(data.description);
      }
    }

    // URL
    if (data.url) {
      const urlInput = await page.$('input[name="url"], input[type="url"], input[placeholder*="url" i]');
      if (urlInput) {
        await urlInput.fill(data.url);
      }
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
  }

  /**
   * Submit form
   */
  private async submitForm(page: Page): Promise<void> {
    // Look for preview button
    const previewButton = await page.$('button:has-text("Preview")');

    if (previewButton) {
      await previewButton.click();
      await page.waitForTimeout(2000);
      await page.click('button:has-text("Submit")');
    } else {
      await page.click('button[type="submit"]');
    }

    // Wait for success
    await page.waitForTimeout(3000);
  }

  /**
   * Bulk submit projects
   */
  async bulkSubmit(projects: ProjectData[]): Promise<Map<string, boolean>> {
    const results = new Map<string, boolean>();

    console.log(`\n📦 Starting bulk submission of ${projects.length} projects`);

    for (const project of projects) {
      const success = await this.submitProject(project);
      results.set(project.title, success);

      console.log(`   ${success ? '✅' : '❌'} ${project.title}`);
    }

    const successful = Array.from(results.values()).filter(v => v).length;
    console.log(`\n📊 Results: ${successful}/${projects.length} successful`);

    return results;
  }

  /**
   * Submit with specific profile
   */
  async submitWithSpecificProfile(
    profileId: string,
    projectData: ProjectData
  ): Promise<boolean> {
    const profile = this.profileManager.getProfile(profileId);

    if (!profile) {
      console.error(`Profile ${profileId} not found`);
      return false;
    }

    return await this.submitWithProfile(profile, projectData);
  }

  /**
   * Check all profiles health
   */
  async checkAllProfilesHealth(): Promise<void> {
    const profiles = this.profileManager.getAllProfiles();

    console.log(`\n🏥 Checking health of ${profiles.length} profiles...`);

    for (const profile of profiles) {
      const health = await this.profileManager.checkProfileHealth(profile.profileInfo.id);

      const status = health.isHealthy ? '✅' : '❌';
      const auth = health.authStatus === 'authenticated' ? '🔓' : '🔒';

      console.log(`   ${status} ${auth} ${profile.profileInfo.name} - ${health.issues?.join(', ') || 'OK'}`);
    }
  }

  /**
   * Get profile manager for direct access
   */
  getProfileManager(): SessionProfileManager {
    return this.profileManager;
  }

  /**
   * Close all contexts
   */
  async close(): Promise<void> {
    await this.profileManager.closeAll();
    console.log('All browser contexts closed');
  }
}

// Example usage
async function main() {
  const automation = new Hot100AISessionAutomation({
    headless: false,
    rotationType: 'round-robin',
    maxConcurrent: 2,
    checkHealthBeforeUse: true
  });

  try {
    await automation.initialize();

    // Check profiles health
    await automation.checkAllProfilesHealth();

    // Submit projects
    const projects: ProjectData[] = [
      {
        title: 'AI Writing Assistant',
        description: 'An AI-powered writing tool that helps create content',
        url: 'https://example.com/ai-writer',
        tags: ['ai', 'writing', 'productivity']
      },
      {
        title: 'Smart Calendar',
        description: 'AI calendar that automatically schedules meetings',
        url: 'https://example.com/smart-calendar',
        tags: ['productivity', 'ai', 'calendar']
      }
    ];

    const results = await automation.bulkSubmit(projects);

    // Print results
    console.log('\n📋 Final Results:');
    results.forEach((success, title) => {
      console.log(`   ${success ? '✅' : '❌'} ${title}`);
    });

  } catch (error) {
    console.error('Error:', error);
  } finally {
    await automation.close();
  }
}

// Run if executed directly
if (require.main === module) {
  main().catch(console.error);
}

export { ProjectData };