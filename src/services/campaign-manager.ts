/**
 * Campaign Manager
 * Manages multi-platform submission campaigns
 */

import { EventEmitter } from 'events';
import { v4 as uuidv4 } from 'uuid';
import { Content } from '../types/platform.types';
import { SubmissionOrchestrator, SubmissionJob } from './submission-orchestrator';
import { ContentTemplateEngine } from './content-template-engine';

export interface Campaign {
  id: string;
  name: string;
  description?: string;
  content: Content;
  templates?: string[];
  platforms: PlatformTarget[];
  schedule: CampaignSchedule;
  status: 'draft' | 'scheduled' | 'running' | 'completed' | 'paused';
  submissions: CampaignSubmission[];
  createdAt: Date;
  updatedAt: Date;
  metadata?: Record<string, any>;
}

export interface PlatformTarget {
  platformId: string;
  enabled: boolean;
  profileIds?: string[];
  config?: Record<string, any>;
  delay?: number; // Delay in minutes after campaign start
  priority?: number;
}

export interface CampaignSchedule {
  type: 'immediate' | 'scheduled' | 'staggered';
  startTime?: Date;
  endTime?: Date;
  platformDelays?: Record<string, number>; // Platform-specific delays in minutes
  timezone?: string;
}

export interface CampaignSubmission {
  jobId: string;
  platformId: string;
  profileId: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  submittedAt?: Date;
  result?: any;
  error?: string;
}

export class CampaignManager extends EventEmitter {
  private campaigns: Map<string, Campaign> = new Map();
  private orchestrator: SubmissionOrchestrator;
  private templateEngine: ContentTemplateEngine;
  private runningCampaigns: Set<string> = new Set();

  constructor(
    orchestrator: SubmissionOrchestrator,
    templateEngine: ContentTemplateEngine
  ) {
    super();
    this.orchestrator = orchestrator;
    this.templateEngine = templateEngine;

    // Listen to orchestrator events
    this.setupOrchestratorListeners();
  }

  /**
   * Create a new campaign
   */
  createCampaign(
    name: string,
    content: Content,
    platforms: PlatformTarget[],
    schedule: CampaignSchedule = { type: 'immediate' },
    description?: string
  ): Campaign {
    const campaign: Campaign = {
      id: uuidv4(),
      name,
      description,
      content,
      platforms,
      schedule,
      status: 'draft',
      submissions: [],
      createdAt: new Date(),
      updatedAt: new Date()
    };

    this.campaigns.set(campaign.id, campaign);
    this.emit('campaign:created', campaign);

    console.log(`📋 Created campaign: ${name} (${campaign.id})`);

    return campaign;
  }

  /**
   * Get campaign by ID
   */
  getCampaign(campaignId: string): Campaign | undefined {
    return this.campaigns.get(campaignId);
  }

  /**
   * Get all campaigns
   */
  getAllCampaigns(): Campaign[] {
    return Array.from(this.campaigns.values());
  }

  /**
   * Get campaigns by status
   */
  getCampaignsByStatus(status: Campaign['status']): Campaign[] {
    return this.getAllCampaigns().filter(c => c.status === status);
  }

  /**
   * Update campaign
   */
  updateCampaign(
    campaignId: string,
    updates: Partial<Campaign>
  ): Campaign | undefined {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign) return undefined;

    // Don't allow updating running campaigns
    if (campaign.status === 'running') {
      throw new Error('Cannot update running campaign');
    }

    Object.assign(campaign, updates, {
      updatedAt: new Date()
    });

    this.emit('campaign:updated', campaign);

    return campaign;
  }

  /**
   * Delete campaign
   */
  deleteCampaign(campaignId: string): boolean {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign) return false;

    // Don't allow deleting running campaigns
    if (campaign.status === 'running') {
      throw new Error('Cannot delete running campaign');
    }

    this.campaigns.delete(campaignId);
    this.emit('campaign:deleted', campaign);

    return true;
  }

  /**
   * Launch campaign
   */
  async launchCampaign(campaignId: string): Promise<void> {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign) {
      throw new Error(`Campaign ${campaignId} not found`);
    }

    if (campaign.status === 'running') {
      throw new Error('Campaign is already running');
    }

    campaign.status = 'running';
    campaign.updatedAt = new Date();
    this.runningCampaigns.add(campaignId);

    this.emit('campaign:launched', campaign);
    console.log(`🚀 Launching campaign: ${campaign.name}`);

    try {
      // Process each platform target
      for (const target of campaign.platforms) {
        if (!target.enabled) continue;

        // Apply content template if specified
        let platformContent = campaign.content;

        if (campaign.templates && campaign.templates.includes(target.platformId)) {
          const template = this.templateEngine.getTemplate(target.platformId);
          if (template) {
            platformContent = await this.templateEngine.applyTemplate(
              campaign.content,
              template
            );
          }
        }

        // Calculate scheduled time based on campaign schedule
        const scheduledTime = this.calculateScheduledTime(campaign.schedule, target);

        // Create submission jobs
        if (target.profileIds && target.profileIds.length > 0) {
          // Use specific profiles
          for (const profileId of target.profileIds) {
            const job = await this.orchestrator.addJob(
              target.platformId,
              platformContent,
              profileId,
              {
                campaignId,
                scheduledTime,
                priority: target.priority
              }
            );

            // Track submission
            campaign.submissions.push({
              jobId: job.id,
              platformId: target.platformId,
              profileId,
              status: 'pending'
            });
          }
        } else {
          // Let orchestrator select profile
          const job = await this.orchestrator.addJob(
            target.platformId,
            platformContent,
            undefined,
            {
              campaignId,
              scheduledTime,
              priority: target.priority
            }
          );

          // Track submission
          campaign.submissions.push({
            jobId: job.id,
            platformId: target.platformId,
            profileId: job.profileId,
            status: 'pending'
          });
        }
      }

      campaign.updatedAt = new Date();
      console.log(`✅ Campaign ${campaign.name} launched with ${campaign.submissions.length} submissions`);

    } catch (error) {
      campaign.status = 'draft';
      this.runningCampaigns.delete(campaignId);
      throw error;
    }
  }

  /**
   * Pause campaign
   */
  pauseCampaign(campaignId: string): boolean {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign || campaign.status !== 'running') return false;

    // Cancel pending submissions
    let cancelled = 0;
    for (const submission of campaign.submissions) {
      if (submission.status === 'pending') {
        if (this.orchestrator.cancelJob(submission.jobId)) {
          submission.status = 'failed';
          submission.error = 'Campaign paused';
          cancelled++;
        }
      }
    }

    campaign.status = 'paused';
    campaign.updatedAt = new Date();
    this.runningCampaigns.delete(campaignId);

    this.emit('campaign:paused', campaign);
    console.log(`⏸️ Campaign ${campaign.name} paused (${cancelled} submissions cancelled)`);

    return true;
  }

  /**
   * Resume campaign
   */
  async resumeCampaign(campaignId: string): Promise<void> {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign || campaign.status !== 'paused') {
      throw new Error('Campaign not paused');
    }

    campaign.status = 'running';
    campaign.updatedAt = new Date();
    this.runningCampaigns.add(campaignId);

    // Re-submit failed submissions
    let resubmitted = 0;
    for (const submission of campaign.submissions) {
      if (submission.status === 'failed' && submission.error === 'Campaign paused') {
        const target = campaign.platforms.find(p => p.platformId === submission.platformId);
        if (target && target.enabled) {
          const job = await this.orchestrator.addJob(
            submission.platformId,
            campaign.content,
            submission.profileId,
            {
              campaignId,
              priority: target.priority
            }
          );

          submission.jobId = job.id;
          submission.status = 'pending';
          submission.error = undefined;
          resubmitted++;
        }
      }
    }

    this.emit('campaign:resumed', campaign);
    console.log(`▶️ Campaign ${campaign.name} resumed (${resubmitted} submissions requeued)`);
  }

  /**
   * Get campaign status
   */
  getCampaignStatus(campaignId: string): {
    campaign: Campaign;
    progress: number;
    stats: {
      total: number;
      pending: number;
      processing: number;
      completed: number;
      failed: number;
    };
  } | undefined {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign) return undefined;

    const stats = {
      total: campaign.submissions.length,
      pending: 0,
      processing: 0,
      completed: 0,
      failed: 0
    };

    for (const submission of campaign.submissions) {
      stats[submission.status]++;
    }

    const progress = stats.total > 0
      ? ((stats.completed + stats.failed) / stats.total) * 100
      : 0;

    return {
      campaign,
      progress,
      stats
    };
  }

  /**
   * Calculate scheduled time for platform
   */
  private calculateScheduledTime(
    schedule: CampaignSchedule,
    target: PlatformTarget
  ): Date | undefined {
    if (schedule.type === 'immediate') {
      if (target.delay && target.delay > 0) {
        return new Date(Date.now() + target.delay * 60000);
      }
      return undefined;
    }

    if (schedule.type === 'scheduled' && schedule.startTime) {
      const baseTime = new Date(schedule.startTime);

      // Add platform-specific delay
      const delay = target.delay || schedule.platformDelays?.[target.platformId] || 0;
      if (delay > 0) {
        baseTime.setMinutes(baseTime.getMinutes() + delay);
      }

      return baseTime;
    }

    if (schedule.type === 'staggered') {
      // Calculate staggered time based on platform order
      const baseTime = schedule.startTime || new Date();
      const delay = target.delay || schedule.platformDelays?.[target.platformId] || 0;

      const staggeredTime = new Date(baseTime);
      staggeredTime.setMinutes(staggeredTime.getMinutes() + delay);

      return staggeredTime;
    }

    return undefined;
  }

  /**
   * Setup orchestrator event listeners
   */
  private setupOrchestratorListeners(): void {
    this.orchestrator.on('job:processing', (job: SubmissionJob) => {
      if (!job.campaignId) return;

      const campaign = this.campaigns.get(job.campaignId);
      if (!campaign) return;

      const submission = campaign.submissions.find(s => s.jobId === job.id);
      if (submission) {
        submission.status = 'processing';
        submission.submittedAt = new Date();
        campaign.updatedAt = new Date();
      }
    });

    this.orchestrator.on('job:completed', (job: SubmissionJob) => {
      if (!job.campaignId) return;

      const campaign = this.campaigns.get(job.campaignId);
      if (!campaign) return;

      const submission = campaign.submissions.find(s => s.jobId === job.id);
      if (submission) {
        submission.status = 'completed';
        submission.result = job.result;
        campaign.updatedAt = new Date();

        // Check if campaign is complete
        this.checkCampaignCompletion(campaign);
      }
    });

    this.orchestrator.on('job:failed', (job: SubmissionJob) => {
      if (!job.campaignId) return;

      const campaign = this.campaigns.get(job.campaignId);
      if (!campaign) return;

      const submission = campaign.submissions.find(s => s.jobId === job.id);
      if (submission) {
        submission.status = 'failed';
        submission.error = job.lastError;
        campaign.updatedAt = new Date();

        // Check if campaign is complete
        this.checkCampaignCompletion(campaign);
      }
    });
  }

  /**
   * Check if campaign is complete
   */
  private checkCampaignCompletion(campaign: Campaign): void {
    const allComplete = campaign.submissions.every(
      s => s.status === 'completed' || s.status === 'failed'
    );

    if (allComplete && campaign.status === 'running') {
      campaign.status = 'completed';
      campaign.updatedAt = new Date();
      this.runningCampaigns.delete(campaign.id);

      this.emit('campaign:completed', campaign);

      // Calculate success rate
      const successCount = campaign.submissions.filter(s => s.status === 'completed').length;
      const successRate = (successCount / campaign.submissions.length) * 100;

      console.log(
        `✅ Campaign ${campaign.name} completed - Success rate: ${successRate.toFixed(1)}%`
      );
    }
  }

  /**
   * Get campaign analytics
   */
  getCampaignAnalytics(campaignId: string): {
    successRate: number;
    platformBreakdown: Record<string, {
      total: number;
      success: number;
      failed: number;
    }>;
    avgProcessingTime: number;
    totalReach?: number;
  } | undefined {
    const campaign = this.campaigns.get(campaignId);
    if (!campaign) return undefined;

    const analytics = {
      successRate: 0,
      platformBreakdown: {} as Record<string, any>,
      avgProcessingTime: 0,
      totalReach: 0
    };

    let totalProcessingTime = 0;
    let processedCount = 0;

    for (const submission of campaign.submissions) {
      // Platform breakdown
      if (!analytics.platformBreakdown[submission.platformId]) {
        analytics.platformBreakdown[submission.platformId] = {
          total: 0,
          success: 0,
          failed: 0
        };
      }

      analytics.platformBreakdown[submission.platformId].total++;

      if (submission.status === 'completed') {
        analytics.platformBreakdown[submission.platformId].success++;
      } else if (submission.status === 'failed') {
        analytics.platformBreakdown[submission.platformId].failed++;
      }

      // Processing time
      if (submission.submittedAt && (submission.status === 'completed' || submission.status === 'failed')) {
        const processingTime = new Date().getTime() - submission.submittedAt.getTime();
        totalProcessingTime += processingTime;
        processedCount++;
      }
    }

    // Calculate averages
    if (campaign.submissions.length > 0) {
      const successCount = campaign.submissions.filter(s => s.status === 'completed').length;
      analytics.successRate = (successCount / campaign.submissions.length) * 100;
    }

    if (processedCount > 0) {
      analytics.avgProcessingTime = totalProcessingTime / processedCount;
    }

    return analytics;
  }
}