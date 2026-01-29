/**
 * Submission Orchestrator
 * Manages queue, scheduling, and coordination of multi-platform submissions
 */

import { EventEmitter } from 'events';
import {
  PlatformAdapter,
  Content,
  Profile,
  SubmissionResult
} from '../types/platform.types';
import { SessionProfileManager } from './session-profile-manager';

export interface SubmissionJob {
  id: string;
  campaignId?: string;
  platformId: string;
  profileId: string;
  content: Content;
  scheduledTime?: Date;
  priority: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  result?: SubmissionResult;
  createdAt: Date;
  updatedAt: Date;
}

export interface QueueConfig {
  maxConcurrent: number;
  retryDelay: number;
  maxRetries: number;
  defaultPriority: number;
}

export class SubmissionOrchestrator extends EventEmitter {
  private platforms: Map<string, PlatformAdapter> = new Map();
  private queue: SubmissionJob[] = [];
  private processing: Set<string> = new Set();
  private profileManager: SessionProfileManager;
  private config: QueueConfig;
  private intervalId?: NodeJS.Timeout | number;
  private jobCounter: number = 0;

  constructor(
    profileManager: SessionProfileManager,
    config: Partial<QueueConfig> = {}
  ) {
    super();
    this.profileManager = profileManager;
    this.config = {
      maxConcurrent: config.maxConcurrent || 3,
      retryDelay: config.retryDelay || 60000, // 1 minute
      maxRetries: config.maxRetries || 3,
      defaultPriority: config.defaultPriority || 5
    };
  }

  /**
   * Register a platform adapter
   */
  registerPlatform(adapter: PlatformAdapter): void {
    this.platforms.set(adapter.platformId, adapter);
    console.log(`✅ Registered platform: ${adapter.platformName}`);
  }

  /**
   * Unregister a platform adapter
   */
  unregisterPlatform(platformId: string): void {
    this.platforms.delete(platformId);
  }

  /**
   * Get registered platform
   */
  getPlatform(platformId: string): PlatformAdapter | undefined {
    return this.platforms.get(platformId);
  }

  /**
   * Get all registered platforms
   */
  getAllPlatforms(): PlatformAdapter[] {
    return Array.from(this.platforms.values());
  }

  /**
   * Add submission job to queue
   */
  async addJob(
    platformId: string,
    content: Content,
    profileId?: string,
    options: Partial<SubmissionJob> = {}
  ): Promise<SubmissionJob> {
    const platform = this.platforms.get(platformId);
    if (!platform) {
      throw new Error(`Platform ${platformId} not registered`);
    }

    // Get or select profile
    let profile: Profile | null = null;

    if (profileId) {
      const browserProfile = this.profileManager.getProfile(profileId);
      if (!browserProfile) {
        throw new Error(`Profile ${profileId} not found`);
      }
      profile = this.convertBrowserProfile(browserProfile);
    } else {
      // Use profile rotation to select best profile
      const profiles = this.profileManager.getProfilesByPlatform(
        this.mapPlatformIdToPlatform(platformId) as any
      );

      if (profiles.length === 0) {
        throw new Error(`No profiles available for platform ${platformId}`);
      }

      const selectedProfile = await this.profileManager.rotateProfile(
        profiles.map(p => p.profileInfo.id)
      );

      if (!selectedProfile) {
        throw new Error('Failed to select profile');
      }

      profile = this.convertBrowserProfile(selectedProfile);
    }

    // Create job
    const job: SubmissionJob = {
      id: `job-${++this.jobCounter}-${Date.now()}`,
      platformId,
      profileId: profile.id,
      content,
      priority: options.priority || this.config.defaultPriority,
      status: 'pending',
      attempts: 0,
      maxAttempts: options.maxAttempts || this.config.maxRetries,
      createdAt: new Date(),
      updatedAt: new Date(),
      ...options
    };

    // Add to queue
    this.queue.push(job);
    this.sortQueue();

    this.emit('job:added', job);
    console.log(`📥 Added job ${job.id} to queue`);

    // Start processing if not running
    this.startProcessing();

    return job;
  }

  /**
   * Schedule a job for future execution
   */
  async scheduleJob(
    platformId: string,
    content: Content,
    scheduledTime: Date,
    profileId?: string,
    options: Partial<SubmissionJob> = {}
  ): Promise<SubmissionJob> {
    return this.addJob(platformId, content, profileId, {
      ...options,
      scheduledTime
    });
  }

  /**
   * Get job by ID
   */
  getJob(jobId: string): SubmissionJob | undefined {
    return this.queue.find(job => job.id === jobId);
  }

  /**
   * Cancel job
   */
  cancelJob(jobId: string): boolean {
    const index = this.queue.findIndex(job => job.id === jobId);

    if (index === -1) return false;

    const job = this.queue[index];

    if (job.status === 'processing') {
      console.warn(`Cannot cancel job ${jobId} - currently processing`);
      return false;
    }

    this.queue.splice(index, 1);
    this.emit('job:cancelled', job);

    return true;
  }

  /**
   * Get queue status
   */
  getQueueStatus(): {
    total: number;
    pending: number;
    processing: number;
    completed: number;
    failed: number;
  } {
    const status = {
      total: this.queue.length,
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0
    };

    for (const job of this.queue) {
      status[job.status]++;
    }

    return status;
  }

  /**
   * Start processing queue
   */
  startProcessing(): void {
    if (this.intervalId) return;

    this.intervalId = setInterval(() => {
      this.processQueue();
    }, 5000); // Check every 5 seconds

    // Process immediately
    this.processQueue();
  }

  /**
   * Stop processing queue
   */
  stopProcessing(): void {
    if (this.intervalId) {
      clearInterval(this.intervalId as any);
      this.intervalId = undefined;
    }
  }

  /**
   * Process queue
   */
  private async processQueue(): Promise<void> {
    // Check concurrent limit
    if (this.processing.size >= this.config.maxConcurrent) {
      return;
    }

    // Get next job to process
    const now = new Date();
    const job = this.queue.find(j =>
      j.status === 'pending' &&
      (!j.scheduledTime || j.scheduledTime <= now) &&
      !this.processing.has(j.id)
    );

    if (!job) return;

    // Mark as processing
    job.status = 'processing';
    job.updatedAt = new Date();
    this.processing.add(job.id);

    this.emit('job:processing', job);
    console.log(`⚙️ Processing job ${job.id}`);

    try {
      // Get platform and profile
      const platform = this.platforms.get(job.platformId);
      if (!platform) {
        throw new Error(`Platform ${job.platformId} not found`);
      }

      const browserProfile = this.profileManager.getProfile(job.profileId);
      if (!browserProfile) {
        throw new Error(`Profile ${job.profileId} not found`);
      }

      const profile = this.convertBrowserProfile(browserProfile);

      // Submit to platform
      const result = await platform.submit(job.content, profile);

      job.result = result;

      if (result.success) {
        job.status = 'completed';
        this.emit('job:completed', job);
        console.log(`✅ Job ${job.id} completed successfully`);

        // Remove from queue if completed
        const index = this.queue.indexOf(job);
        if (index !== -1) {
          this.queue.splice(index, 1);
        }
      } else {
        throw new Error(result.error || 'Submission failed');
      }

    } catch (error) {
      job.attempts++;
      job.lastError = error instanceof Error ? error.message : 'Unknown error';
      job.updatedAt = new Date();

      console.error(`❌ Job ${job.id} failed:`, job.lastError);

      if (job.attempts >= job.maxAttempts) {
        job.status = 'failed';
        this.emit('job:failed', job);

        // Remove from queue if max attempts reached
        const index = this.queue.indexOf(job);
        if (index !== -1) {
          this.queue.splice(index, 1);
        }
      } else {
        // Retry after delay
        job.status = 'pending';
        job.scheduledTime = new Date(Date.now() + this.config.retryDelay);
        this.emit('job:retry', job);
        console.log(`🔄 Job ${job.id} will retry (attempt ${job.attempts}/${job.maxAttempts})`);
      }
    } finally {
      this.processing.delete(job.id);
    }
  }

  /**
   * Sort queue by priority and scheduled time
   */
  private sortQueue(): void {
    this.queue.sort((a, b) => {
      // Scheduled time takes precedence
      if (a.scheduledTime && b.scheduledTime) {
        return a.scheduledTime.getTime() - b.scheduledTime.getTime();
      }

      if (a.scheduledTime) return 1;
      if (b.scheduledTime) return -1;

      // Then sort by priority (higher first)
      return b.priority - a.priority;
    });
  }

  /**
   * Convert browser profile to platform profile
   */
  private convertBrowserProfile(browserProfile: any): Profile {
    return {
      id: browserProfile.profileInfo.id,
      name: browserProfile.profileInfo.name,
      platform: browserProfile.profileInfo.platform,
      sessionData: browserProfile.sessionData,
      status: browserProfile.profileInfo.status,
      lastUsed: browserProfile.profileInfo.lastUsed
        ? new Date(browserProfile.profileInfo.lastUsed)
        : undefined,
      usageCount: browserProfile.profileInfo.usageCount || 0
    };
  }

  /**
   * Map platform ID to platform name
   */
  private mapPlatformIdToPlatform(platformId: string): string {
    const mappings: Record<string, string> = {
      'hot100ai': 'google',
      'producthunt': 'google',
      'twitter': 'x',
      'facebook': 'facebook',
      'linkedin': 'linkedin'
    };

    return mappings[platformId] || 'google';
  }

  /**
   * Clear completed and failed jobs
   */
  clearCompleted(): number {
    const before = this.queue.length;
    this.queue = this.queue.filter(
      job => job.status !== 'completed' && job.status !== 'failed'
    );
    const removed = before - this.queue.length;

    if (removed > 0) {
      console.log(`🧹 Cleared ${removed} completed/failed jobs`);
    }

    return removed;
  }

  /**
   * Get queue statistics
   */
  getStatistics(): {
    platforms: Record<string, number>;
    profiles: Record<string, number>;
    avgProcessingTime: number;
    successRate: number;
  } {
    const stats = {
      platforms: {} as Record<string, number>,
      profiles: {} as Record<string, number>,
      avgProcessingTime: 0,
      successRate: 0
    };

    let totalTime = 0;
    let totalProcessed = 0;
    let totalSuccess = 0;

    for (const job of this.queue) {
      // Count by platform
      stats.platforms[job.platformId] = (stats.platforms[job.platformId] || 0) + 1;

      // Count by profile
      stats.profiles[job.profileId] = (stats.profiles[job.profileId] || 0) + 1;

      // Calculate processing time
      if (job.status === 'completed' || job.status === 'failed') {
        const processingTime = job.updatedAt.getTime() - job.createdAt.getTime();
        totalTime += processingTime;
        totalProcessed++;

        if (job.status === 'completed') {
          totalSuccess++;
        }
      }
    }

    if (totalProcessed > 0) {
      stats.avgProcessingTime = totalTime / totalProcessed;
      stats.successRate = (totalSuccess / totalProcessed) * 100;
    }

    return stats;
  }
}