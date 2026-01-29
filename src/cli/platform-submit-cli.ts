#!/usr/bin/env node

/**
 * Multi-Platform Submission CLI
 * Main entry point for the submission system
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import chalk from 'chalk';
import ora from 'ora';
import dotenv from 'dotenv';
import { CollaborativeProfileManager } from '../services/collaborative-profile-manager';
import { SubmissionOrchestrator } from '../services/submission-orchestrator';
import { CampaignManager } from '../services/campaign-manager';
import { ContentTemplateEngine } from '../services/content-template-engine';
import { Hot100AIAdapter } from '../adapters/hot100ai-adapter';
import { ProductHuntAdapter } from '../adapters/producthunt-adapter';
import { TwitterAdapter } from '../adapters/twitter-adapter';
import { LinkedInAdapter } from '../adapters/linkedin-adapter';
import { Content } from '../types/platform.types';
import { PlatformTarget } from '../services/campaign-manager';

dotenv.config();

// Initialize services
let profileManager: CollaborativeProfileManager;
let orchestrator: SubmissionOrchestrator;
let campaignManager: CampaignManager;
let templateEngine: ContentTemplateEngine;

/**
 * Initialize all services
 */
async function initializeServices(): Promise<void> {
  const spinner = ora('Initializing services...').start();

  try {
    // Initialize profile manager
    profileManager = new CollaborativeProfileManager({
      enableCloudSync: true,
      encryptionKey: process.env.ENCRYPTION_KEY,
      autoSync: true
    });

    await profileManager.initialize();

    // Initialize template engine
    templateEngine = new ContentTemplateEngine();

    // Initialize orchestrator
    orchestrator = new SubmissionOrchestrator(profileManager, {
      maxConcurrent: parseInt(process.env.MAX_CONCURRENT || '3'),
      retryDelay: 60000,
      maxRetries: 3
    });

    // Register all platform adapters
    orchestrator.registerPlatform(new Hot100AIAdapter());
    orchestrator.registerPlatform(new ProductHuntAdapter());
    orchestrator.registerPlatform(new TwitterAdapter());
    orchestrator.registerPlatform(new LinkedInAdapter());

    // Initialize campaign manager
    campaignManager = new CampaignManager(orchestrator, templateEngine);

    spinner.succeed('Services initialized');
  } catch (error) {
    spinner.fail('Failed to initialize services');
    console.error(error);
    process.exit(1);
  }
}

/**
 * Quick submit to single platform
 */
async function quickSubmit(): Promise<void> {
  await initializeServices();

  // Get available platforms
  const platforms = orchestrator.getAllPlatforms();

  if (platforms.length === 0) {
    console.log(chalk.yellow('No platforms registered'));
    return;
  }

  // Prompt for submission details
  const answers = await inquirer.prompt([
    {
      type: 'list',
      name: 'platformId',
      message: 'Select platform:',
      choices: platforms.map(p => ({
        name: `${p.platformName} (${p.platformType})`,
        value: p.platformId
      }))
    },
    {
      type: 'input',
      name: 'title',
      message: 'Title:',
      validate: (input: string) => input.length > 0 || 'Title is required'
    },
    {
      type: 'editor',
      name: 'description',
      message: 'Description:',
      validate: (input: string) => input.length > 0 || 'Description is required'
    },
    {
      type: 'input',
      name: 'url',
      message: 'URL (optional):'
    },
    {
      type: 'input',
      name: 'tags',
      message: 'Tags (comma-separated):',
      filter: (input: string) => input ? input.split(',').map((t: string) => t.trim()) : []
    }
  ]);

  // Create content
  const content: Content = {
    title: answers.title,
    description: answers.description,
    url: answers.url || undefined,
    tags: answers.tags.length > 0 ? answers.tags : undefined
  };

  // Get profiles for platform
  const platformProfiles = profileManager.getProfilesByPlatform(
    answers.platformId === 'hot100ai' ? 'google' : answers.platformId
  );

  if (platformProfiles.length === 0) {
    console.log(chalk.yellow('No profiles available for this platform'));
    console.log('Please set up a profile first using the profile manager');
    return;
  }

  let profileId: string | undefined;

  if (platformProfiles.length > 1) {
    const { selectedProfile } = await inquirer.prompt([
      {
        type: 'list',
        name: 'selectedProfile',
        message: 'Select profile:',
        choices: [
          { name: 'Auto-select (rotation)', value: undefined },
          ...platformProfiles.map(p => ({
            name: `${p.profileInfo.name} (${p.profileInfo.status})`,
            value: p.profileInfo.id
          }))
        ]
      }
    ]);
    profileId = selectedProfile;
  }

  // Submit
  const spinner = ora('Submitting...').start();

  try {
    const job = await orchestrator.addJob(
      answers.platformId,
      content,
      profileId
    );

    spinner.text = `Job ${job.id} added to queue`;

    // Wait for completion
    await new Promise<void>((resolve) => {
      const checkInterval = setInterval(() => {
        const currentJob = orchestrator.getJob(job.id);

        if (!currentJob) {
          clearInterval(checkInterval);
          resolve();
          return;
        }

        spinner.text = `Status: ${currentJob.status}`;

        if (currentJob.status === 'completed') {
          spinner.succeed(`✅ Submitted successfully to ${answers.platformId}`);
          if (currentJob.result?.url) {
            console.log(`URL: ${currentJob.result.url}`);
          }
          clearInterval(checkInterval);
          resolve();
        } else if (currentJob.status === 'failed') {
          spinner.fail(`❌ Submission failed: ${currentJob.lastError}`);
          clearInterval(checkInterval);
          resolve();
        }
      }, 2000);
    });

  } catch (error) {
    spinner.fail('Submission failed');
    console.error(error);
  }
}

/**
 * Create and launch campaign
 */
async function createCampaign(): Promise<void> {
  await initializeServices();

  console.log(chalk.bold.cyan('\n🚀 Create Multi-Platform Campaign\n'));

  // Get campaign details
  const campaignDetails = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Campaign name:',
      validate: (input: string) => input.length > 0 || 'Name is required'
    },
    {
      type: 'input',
      name: 'description',
      message: 'Campaign description (optional):'
    }
  ]);

  // Get content
  console.log(chalk.bold('\n📝 Content Details:\n'));

  const content = await inquirer.prompt([
    {
      type: 'input',
      name: 'title',
      message: 'Title:',
      validate: (input: string) => input.length > 0 || 'Title is required'
    },
    {
      type: 'editor',
      name: 'description',
      message: 'Description:',
      validate: (input: string) => input.length > 0 || 'Description is required'
    },
    {
      type: 'input',
      name: 'url',
      message: 'URL:'
    },
    {
      type: 'input',
      name: 'tags',
      message: 'Tags (comma-separated):',
      filter: (input: string) => input ? input.split(',').map((t: string) => t.trim()) : []
    }
  ]);

  // Select platforms
  console.log(chalk.bold('\n🎯 Platform Selection:\n'));

  const platforms = orchestrator.getAllPlatforms();
  const { selectedPlatforms } = await inquirer.prompt([
    {
      type: 'checkbox',
      name: 'selectedPlatforms',
      message: 'Select platforms:',
      choices: platforms.map(p => ({
        name: `${p.platformName} (${p.platformType})`,
        value: p.platformId,
        checked: true
      }))
    }
  ]);

  // Configure platform targets
  const platformTargets: PlatformTarget[] = [];

  for (const platformId of selectedPlatforms) {
    console.log(chalk.gray(`\nConfiguring ${platformId}:`));

    const { delay, priority } = await inquirer.prompt([
      {
        type: 'number',
        name: 'delay',
        message: 'Delay in minutes (0 for immediate):',
        default: 0
      },
      {
        type: 'number',
        name: 'priority',
        message: 'Priority (1-10, higher = more priority):',
        default: 5
      }
    ]);

    platformTargets.push({
      platformId,
      enabled: true,
      delay,
      priority
    });
  }

  // Schedule type
  const { scheduleType } = await inquirer.prompt([
    {
      type: 'list',
      name: 'scheduleType',
      message: 'When to launch:',
      choices: [
        { name: 'Launch immediately', value: 'immediate' },
        { name: 'Schedule for later', value: 'scheduled' },
        { name: 'Staggered release', value: 'staggered' }
      ]
    }
  ]);

  let schedule: any = { type: scheduleType };

  if (scheduleType === 'scheduled') {
    const { startTime } = await inquirer.prompt([
      {
        type: 'input',
        name: 'startTime',
        message: 'Start time (YYYY-MM-DD HH:mm):',
        validate: (input: string) => {
          const date = new Date(input);
          return !isNaN(date.getTime()) || 'Invalid date format';
        }
      }
    ]);
    schedule.startTime = new Date(startTime);
  }

  // Create campaign
  const campaign = campaignManager.createCampaign(
    campaignDetails.name,
    {
      title: content.title,
      description: content.description,
      url: content.url || undefined,
      tags: content.tags.length > 0 ? content.tags : undefined
    },
    platformTargets,
    schedule,
    campaignDetails.description
  );

  console.log(chalk.green(`\n✅ Campaign "${campaign.name}" created (${campaign.id})\n`));

  // Ask to launch
  const { shouldLaunch } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'shouldLaunch',
      message: 'Launch campaign now?',
      default: true
    }
  ]);

  if (shouldLaunch) {
    const spinner = ora('Launching campaign...').start();

    try {
      await campaignManager.launchCampaign(campaign.id);
      spinner.succeed('Campaign launched successfully');

      // Monitor progress
      console.log(chalk.bold('\n📊 Campaign Progress:\n'));

      const monitorInterval = setInterval(() => {
        const status = campaignManager.getCampaignStatus(campaign.id);

        if (!status) {
          clearInterval(monitorInterval);
          return;
        }

        console.clear();
        console.log(chalk.bold(`\n📊 Campaign: ${status.campaign.name}\n`));
        console.log(`Status: ${status.campaign.status}`);
        console.log(`Progress: ${status.progress.toFixed(1)}%`);
        console.log(`\nSubmissions:`);
        console.log(`  Pending: ${status.stats.pending}`);
        console.log(`  Processing: ${status.stats.processing}`);
        console.log(`  Completed: ${chalk.green(status.stats.completed)}`);
        console.log(`  Failed: ${chalk.red(status.stats.failed)}`);

        if (status.campaign.status === 'completed') {
          console.log(chalk.green('\n✅ Campaign completed!'));

          // Show analytics
          const analytics = campaignManager.getCampaignAnalytics(campaign.id);
          if (analytics) {
            console.log(chalk.bold('\n📈 Analytics:'));
            console.log(`  Success Rate: ${analytics.successRate.toFixed(1)}%`);
            console.log(`  Avg Processing Time: ${(analytics.avgProcessingTime / 1000).toFixed(1)}s`);
          }

          clearInterval(monitorInterval);
        }
      }, 3000);

    } catch (error) {
      spinner.fail('Failed to launch campaign');
      console.error(error);
    }
  }
}

/**
 * List campaigns
 */
async function listCampaigns(): Promise<void> {
  await initializeServices();

  const campaigns = campaignManager.getAllCampaigns();

  if (campaigns.length === 0) {
    console.log(chalk.yellow('No campaigns found'));
    return;
  }

  console.log(chalk.bold('\n📋 Campaigns:\n'));

  for (const campaign of campaigns) {
    const status = campaignManager.getCampaignStatus(campaign.id);

    console.log(chalk.bold(`${campaign.name} (${campaign.id})`));
    console.log(`  Status: ${campaign.status}`);
    console.log(`  Created: ${campaign.createdAt.toLocaleString()}`);

    if (status) {
      console.log(`  Progress: ${status.progress.toFixed(1)}%`);
      console.log(`  Submissions: ${status.stats.completed}/${status.stats.total}`);
    }

    console.log();
  }
}

/**
 * Main CLI program
 */
const program = new Command();

program
  .name('platform-submit')
  .description('Multi-platform submission system')
  .version('1.0.0');

program
  .command('submit')
  .description('Quick submit to a single platform')
  .action(async () => {
    await quickSubmit();
    process.exit(0);
  });

program
  .command('campaign')
  .description('Create and launch a multi-platform campaign')
  .action(async () => {
    await createCampaign();
  });

program
  .command('campaigns')
  .description('List all campaigns')
  .action(async () => {
    await listCampaigns();
    process.exit(0);
  });

program
  .command('queue')
  .description('View submission queue status')
  .action(async () => {
    await initializeServices();

    const status = orchestrator.getQueueStatus();
    const stats = orchestrator.getStatistics();

    console.log(chalk.bold('\n📊 Queue Status:\n'));
    console.log(`Total jobs: ${status.total}`);
    console.log(`Pending: ${status.pending}`);
    console.log(`Processing: ${status.processing}`);
    console.log(`Completed: ${chalk.green(status.completed)}`);
    console.log(`Failed: ${chalk.red(status.failed)}`);

    console.log(chalk.bold('\n📈 Statistics:\n'));
    console.log(`Success rate: ${stats.successRate.toFixed(1)}%`);
    console.log(`Avg processing time: ${(stats.avgProcessingTime / 1000).toFixed(1)}s`);

    console.log(chalk.bold('\n🎯 By Platform:'));
    for (const [platform, count] of Object.entries(stats.platforms)) {
      console.log(`  ${platform}: ${count}`);
    }

    process.exit(0);
  });

// Parse command line arguments
program.parse(process.argv);

// Show help if no command provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}