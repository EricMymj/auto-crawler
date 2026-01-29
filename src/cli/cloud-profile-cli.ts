#!/usr/bin/env node

/**
 * Cloud-enabled Profile CLI with Supabase integration
 */

import { Command } from 'commander';
import inquirer from 'inquirer';
import chalk from 'chalk';
import Table from 'cli-table3';
import ora from 'ora';
import { CollaborativeProfileManager } from '../services/collaborative-profile-manager';
import { isSupabaseConfigured } from '../config/supabase.config';
import * as dotenv from 'dotenv';

dotenv.config();

const program = new Command();
let profileManager: CollaborativeProfileManager;

// Initialize manager
async function initializeManager(requireAuth: boolean = false): Promise<void> {
  if (!profileManager) {
    profileManager = new CollaborativeProfileManager({
      enableCloudSync: isSupabaseConfigured(),
      encryptionKey: process.env.ENCRYPTION_KEY,
      autoSync: true,
      syncInterval: 15
    });

    if (requireAuth && isSupabaseConfigured()) {
      const { email, password } = await inquirer.prompt([
        {
          type: 'input',
          name: 'email',
          message: 'Supabase email:',
          default: process.env.SUPABASE_USER_EMAIL
        },
        {
          type: 'password',
          name: 'password',
          message: 'Supabase password:',
          mask: '*',
          when: () => !process.env.SUPABASE_USER_PASSWORD
        }
      ]);

      await profileManager.initializeWithCloud(
        email,
        password || process.env.SUPABASE_USER_PASSWORD
      );
    } else {
      await profileManager.initialize();
    }
  }
}

// Cloud sync command
async function cloudSync() {
  const spinner = ora('Initializing cloud sync...').start();

  try {
    await initializeManager(true);
    spinner.text = 'Syncing profiles with cloud...';

    await profileManager.syncFromCloud();

    spinner.succeed('Cloud sync completed');

    // Show sync status
    const stats = profileManager.getStatistics();
    console.log('\n📊 Sync Status:');
    console.log(`  Local profiles: ${stats.total}`);
    console.log(`  Active: ${chalk.green(stats.active)}`);
    console.log(`  Needs login: ${chalk.yellow(stats.needsLogin)}`);
  } catch (error) {
    spinner.fail('Cloud sync failed');
    console.error(chalk.red('Error:'), error);
  }
}

// Upload profile to cloud
async function uploadProfile() {
  await initializeManager(true);

  const profiles = profileManager.getAllProfiles();

  if (profiles.length === 0) {
    console.log(chalk.yellow('No profiles to upload'));
    return;
  }

  const { profileIds } = await inquirer.prompt([
    {
      type: 'checkbox',
      name: 'profileIds',
      message: 'Select profiles to upload:',
      choices: profiles.map(p => ({
        name: `${p.profileInfo.name} (${p.profileInfo.platform})`,
        value: p.profileInfo.id,
        checked: false
      }))
    }
  ]);

  const spinner = ora('Uploading profiles...').start();

  for (const profileId of profileIds) {
    try {
      await profileManager.syncProfileToCloud(profileId);
      const profile = profileManager.getProfile(profileId);
      spinner.succeed(`Uploaded: ${profile?.profileInfo.name}`);
    } catch (error) {
      spinner.fail(`Failed to upload profile ${profileId}`);
      console.error(error);
    }
  }
}

// List cloud profiles
async function listCloudProfiles() {
  await initializeManager(true);

  const spinner = ora('Fetching cloud profiles...').start();

  try {
    const shared = await profileManager.getSharedProfiles();

    spinner.stop();

    if (shared.length === 0) {
      console.log(chalk.yellow('No cloud profiles found'));
      return;
    }

    const table = new (Table as any)({
      head: ['Name', 'Platform', 'Owner', 'Status', 'Last Used'],
      colWidths: [25, 12, 25, 12, 20]
    });

    for (const profile of shared) {
      table.push([
        profile.profileInfo.name,
        profile.profileInfo.platform,
        profile.profileInfo.email || 'You',
        profile.profileInfo.status === 'active'
          ? chalk.green(profile.profileInfo.status)
          : chalk.yellow(profile.profileInfo.status),
        profile.profileInfo.lastUsed
          ? new Date(profile.profileInfo.lastUsed).toLocaleDateString()
          : 'Never'
      ]);
    }

    console.log(table.toString());
  } catch (error) {
    spinner.fail('Failed to fetch cloud profiles');
    console.error(error);
  }
}

// Create organization
async function createOrganization() {
  await initializeManager(true);

  const { name } = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Organization name:',
      validate: (input: string) => input.length > 0 || 'Name is required'
    }
  ]);

  const spinner = ora('Creating organization...').start();

  try {
    const org = await profileManager.createOrganization(name);
    spinner.succeed(`Organization "${org.name}" created`);
    console.log(chalk.gray(`Organization ID: ${org.id}`));
  } catch (error) {
    spinner.fail('Failed to create organization');
    console.error(error);
  }
}

// Add team member
async function addTeamMember() {
  await initializeManager(true);

  const { email } = await inquirer.prompt([
    {
      type: 'input',
      name: 'email',
      message: 'Team member email:',
      validate: (input: string) => input.includes('@') || 'Valid email required'
    }
  ]);

  const spinner = ora('Adding team member...').start();

  try {
    await profileManager.addOrganizationMember(email);
    spinner.succeed(`Added ${email} to organization`);
  } catch (error) {
    spinner.fail('Failed to add team member');
    console.error(error);
  }
}

// Share profile
async function shareProfile() {
  await initializeManager(true);

  const profiles = profileManager.getAllProfiles();

  if (profiles.length === 0) {
    console.log(chalk.yellow('No profiles to share'));
    return;
  }

  const { profileId, shareType } = await inquirer.prompt([
    {
      type: 'list',
      name: 'profileId',
      message: 'Select profile to share:',
      choices: profiles.map(p => ({
        name: `${p.profileInfo.name} (${p.profileInfo.platform})`,
        value: p.profileInfo.id
      }))
    },
    {
      type: 'list',
      name: 'shareType',
      message: 'Share with:',
      choices: [
        { name: 'Organization', value: 'org' },
        { name: 'Specific user', value: 'user' }
      ]
    }
  ]);

  const spinner = ora('Sharing profile...').start();

  try {
    if (shareType === 'org') {
      await profileManager.shareProfileWithOrganization(profileId);
      spinner.succeed('Profile shared with organization');
    } else {
      // Share with specific user (implement if needed)
      spinner.fail('User sharing not yet implemented');
    }
  } catch (error) {
    spinner.fail('Failed to share profile');
    console.error(error);
  }
}

// View usage statistics
async function viewStatistics() {
  await initializeManager(true);

  const spinner = ora('Fetching statistics...').start();

  try {
    const stats = await profileManager.getUsageStatistics();

    spinner.stop();

    if (stats.length === 0) {
      console.log(chalk.yellow('No usage data available'));
      return;
    }

    const table = new (Table as any)({
      head: ['Profile', 'Platform', 'Total Uses', 'Success Rate', 'Avg Duration', 'Last 30 Days'],
      colWidths: [20, 10, 12, 14, 14, 14]
    });

    for (const stat of stats) {
      table.push([
        stat.profile_name,
        stat.platform,
        stat.total_uses.toString(),
        `${(stat.success_rate * 100).toFixed(1)}%`,
        stat.avg_duration_ms ? `${stat.avg_duration_ms}ms` : 'N/A',
        stat.last_30_days_uses.toString()
      ]);
    }

    console.log('\n📊 Usage Statistics:');
    console.log(table.toString());
  } catch (error) {
    spinner.fail('Failed to fetch statistics');
    console.error(error);
  }
}

// View activity logs
async function viewActivityLogs() {
  await initializeManager(true);

  const { limit } = await inquirer.prompt([
    {
      type: 'number',
      name: 'limit',
      message: 'Number of logs to show:',
      default: 50
    }
  ]);

  const spinner = ora('Fetching activity logs...').start();

  try {
    const logs = await profileManager.getActivityLogs(undefined, limit);

    spinner.stop();

    if (logs.length === 0) {
      console.log(chalk.yellow('No activity logs found'));
      return;
    }

    console.log('\n📋 Recent Activity:');
    for (const log of logs) {
      const time = new Date(log.created_at).toLocaleString();
      const status = log.success ? chalk.green('✓') : chalk.red('✗');
      console.log(`${status} [${time}] ${log.action}`);
      if (log.error_message) {
        console.log(chalk.red(`   Error: ${log.error_message}`));
      }
    }
  } catch (error) {
    spinner.fail('Failed to fetch activity logs');
    console.error(error);
  }
}

// Interactive mode
async function interactiveMode() {
  console.log(chalk.bold.cyan('☁️  Cloud Profile Manager\n'));

  await initializeManager(false);

  let exit = false;

  while (!exit) {
    const cloudEnabled = isSupabaseConfigured();

    const choices = [
      { name: '➕ Create profile', value: 'create' },
      { name: '🔐 Log in to profile', value: 'login' },
      { name: '📋 List local profiles', value: 'list' }
    ];

    if (cloudEnabled) {
      choices.push(
        { name: '☁️  Sync with cloud', value: 'sync' },
        { name: '⬆️  Upload to cloud', value: 'upload' },
        { name: '📥 List cloud profiles', value: 'cloud-list' },
        { name: '👥 Create organization', value: 'create-org' },
        { name: '➕ Add team member', value: 'add-member' },
        { name: '🔗 Share profile', value: 'share' },
        { name: '📊 View statistics', value: 'stats' },
        { name: '📜 Activity logs', value: 'logs' }
      );
    }

    choices.push({ name: '❌ Exit', value: 'exit' });

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: 'What would you like to do?',
        choices
      }
    ]);

    switch (action) {
      case 'sync':
        await cloudSync();
        break;
      case 'upload':
        await uploadProfile();
        break;
      case 'cloud-list':
        await listCloudProfiles();
        break;
      case 'create-org':
        await createOrganization();
        break;
      case 'add-member':
        await addTeamMember();
        break;
      case 'share':
        await shareProfile();
        break;
      case 'stats':
        await viewStatistics();
        break;
      case 'logs':
        await viewActivityLogs();
        break;
      case 'exit':
        exit = true;
        break;
      // Add other cases as needed
    }

    if (!exit) {
      console.log('\n' + '='.repeat(50) + '\n');
    }
  }

  await profileManager.cleanup();
  console.log(chalk.cyan('\nGoodbye! 👋'));
}

// Set up CLI commands
program
  .name('cloud-profiles')
  .description('Cloud-enabled profile management with Supabase')
  .version('1.0.0');

program
  .command('sync')
  .description('Sync profiles with cloud')
  .action(async () => {
    await cloudSync();
    process.exit(0);
  });

program
  .command('upload')
  .description('Upload profiles to cloud')
  .action(async () => {
    await uploadProfile();
    process.exit(0);
  });

program
  .command('cloud-list')
  .description('List cloud profiles')
  .action(async () => {
    await listCloudProfiles();
    process.exit(0);
  });

program
  .command('org:create')
  .description('Create organization')
  .action(async () => {
    await createOrganization();
    process.exit(0);
  });

program
  .command('org:add-member')
  .description('Add team member')
  .action(async () => {
    await addTeamMember();
    process.exit(0);
  });

program
  .command('share')
  .description('Share profile')
  .action(async () => {
    await shareProfile();
    process.exit(0);
  });

program
  .command('stats')
  .description('View usage statistics')
  .action(async () => {
    await viewStatistics();
    process.exit(0);
  });

program
  .command('logs')
  .description('View activity logs')
  .action(async () => {
    await viewActivityLogs();
    process.exit(0);
  });

program
  .command('interactive')
  .alias('i')
  .description('Run in interactive mode')
  .action(async () => {
    await interactiveMode();
    process.exit(0);
  });

// Parse command line arguments
program.parse(process.argv);

// Show help if no command provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}