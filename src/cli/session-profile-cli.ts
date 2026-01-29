#!/usr/bin/env node

/**
 * CLI for managing session-based profiles (no password storage)
 */

import { Command } from 'commander';
import * as inquirer from 'inquirer';
import * as chalk from 'chalk';
import * as Table from 'cli-table3';
import { SessionProfileManager } from '../services/session-profile-manager';
import { ProfileSettings } from '../types/profile-session.types';
import * as ora from 'ora';

const program = new Command();
let profileManager: SessionProfileManager;

// Initialize profile manager
async function initializeManager(): Promise<void> {
  if (!profileManager) {
    profileManager = new SessionProfileManager();
    await profileManager.initialize();
  }
}

// Create new profile
async function createProfile() {
  await initializeManager();

  const answers = await inquirer.prompt([
    {
      type: 'input',
      name: 'name',
      message: 'Profile name:',
      validate: (input) => input.length > 0 || 'Name is required'
    },
    {
      type: 'list',
      name: 'platform',
      message: 'Platform:',
      choices: [
        { name: 'Google', value: 'google' },
        { name: 'X (Twitter)', value: 'x' },
        { name: 'GitHub', value: 'github' },
        { name: 'Facebook', value: 'facebook' },
        { name: 'LinkedIn', value: 'linkedin' }
      ]
    },
    {
      type: 'list',
      name: 'browser',
      message: 'Browser type:',
      choices: ['chromium', 'firefox', 'webkit'],
      default: 'chromium'
    },
    {
      type: 'confirm',
      name: 'useProxy',
      message: 'Configure proxy?',
      default: false
    }
  ]);

  let settings: ProfileSettings = {};

  if (answers.useProxy) {
    const proxyAnswers = await inquirer.prompt([
      {
        type: 'input',
        name: 'server',
        message: 'Proxy server (e.g., http://proxy.example.com:8080):',
        validate: (input) => input.length > 0 || 'Proxy server is required'
      },
      {
        type: 'input',
        name: 'bypass',
        message: 'Bypass domains (comma-separated, optional):'
      }
    ]);

    settings.proxy = {
      server: proxyAnswers.server,
      bypass: proxyAnswers.bypass ? proxyAnswers.bypass.split(',').map((s: string) => s.trim()) : undefined
    };
  }

  // Advanced settings
  const { advancedSettings } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'advancedSettings',
      message: 'Configure advanced settings?',
      default: false
    }
  ]);

  if (advancedSettings) {
    const advanced = await inquirer.prompt([
      {
        type: 'input',
        name: 'timezone',
        message: 'Timezone (e.g., America/New_York):',
        default: 'America/New_York'
      },
      {
        type: 'input',
        name: 'locale',
        message: 'Locale (e.g., en-US):',
        default: 'en-US'
      },
      {
        type: 'input',
        name: 'viewport',
        message: 'Viewport (width,height):',
        default: '1280,720'
      }
    ]);

    if (advanced.timezone) settings.timezone = advanced.timezone;
    if (advanced.locale) settings.locale = advanced.locale;
    if (advanced.viewport) {
      const [width, height] = advanced.viewport.split(',').map(Number);
      settings.viewport = { width, height };
    }
  }

  try {
    const profile = await profileManager.createProfile(
      answers.name,
      answers.platform,
      Object.keys(settings).length > 0 ? settings : undefined
    );

    console.log(chalk.green(`\n✅ Profile "${profile.profileInfo.name}" created!`));
    console.log(chalk.gray(`Profile ID: ${profile.profileInfo.id}`));

    // Ask if user wants to set up login now
    const { loginNow } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'loginNow',
        message: 'Would you like to log in to this profile now?',
        default: true
      }
    ]);

    if (loginNow) {
      await setupProfileLogin(profile.profileInfo.id, answers.browser);
    } else {
      console.log(chalk.yellow('\n⚠️  Remember to log in to this profile before using it.'));
      console.log(chalk.gray('Run: npm run profiles:login'));
    }
  } catch (error) {
    console.error(chalk.red('Failed to create profile:'), error);
  }
}

// Setup profile login
async function setupProfileLogin(profileId?: string, browserType?: string) {
  await initializeManager();

  if (!profileId) {
    const profiles = profileManager.getAllProfiles();

    if (profiles.length === 0) {
      console.log(chalk.yellow('No profiles found. Create one first.'));
      return;
    }

    const answer = await inquirer.prompt([
      {
        type: 'list',
        name: 'profileId',
        message: 'Select profile to log in:',
        choices: profiles.map(p => ({
          name: `${p.profileInfo.name} (${p.profileInfo.platform}) - ${p.profileInfo.status}`,
          value: p.profileInfo.id
        }))
      }
    ]);

    profileId = answer.profileId;
  }

  if (!browserType) {
    const answer = await inquirer.prompt([
      {
        type: 'list',
        name: 'browserType',
        message: 'Browser type:',
        choices: ['chromium', 'firefox', 'webkit'],
        default: 'chromium'
      }
    ]);
    browserType = answer.browserType;
  }

  const spinner = ora('Opening browser for login...').start();

  try {
    const success = await profileManager.setupProfileLogin(
      profileId,
      browserType as 'chromium' | 'firefox' | 'webkit'
    );

    spinner.stop();

    if (success) {
      console.log(chalk.green('\n✅ Login successful! Session saved.'));
    } else {
      console.log(chalk.red('\n❌ Login was not completed.'));
    }
  } catch (error) {
    spinner.stop();
    console.error(chalk.red('Login setup failed:'), error);
  }
}

// List all profiles
async function listProfiles() {
  await initializeManager();

  const profiles = profileManager.getAllProfiles();

  if (profiles.length === 0) {
    console.log(chalk.yellow('No profiles found.'));
    return;
  }

  const table = new Table({
    head: ['Name', 'Platform', 'Status', 'Email', 'Last Used', 'Usage'],
    colWidths: [20, 10, 12, 25, 20, 8]
  });

  for (const profile of profiles) {
    const statusColor = profile.profileInfo.status === 'active'
      ? chalk.green(profile.profileInfo.status)
      : profile.profileInfo.status === 'needs_login'
      ? chalk.yellow(profile.profileInfo.status)
      : chalk.red(profile.profileInfo.status);

    table.push([
      profile.profileInfo.name,
      profile.profileInfo.platform,
      statusColor,
      profile.profileInfo.email || 'Not detected',
      profile.profileInfo.lastUsed
        ? new Date(profile.profileInfo.lastUsed).toLocaleDateString()
        : 'Never',
      profile.profileInfo.usageCount.toString()
    ]);
  }

  console.log(table.toString());

  // Show statistics
  const stats = profileManager.getStatistics();
  console.log('\n' + chalk.bold('Statistics:'));
  console.log(`  Total profiles: ${stats.total}`);
  console.log(`  Active: ${chalk.green(stats.active)}`);
  console.log(`  Needs login: ${chalk.yellow(stats.needsLogin)}`);
  console.log(`  By platform:`);
  Object.entries(stats.byPlatform).forEach(([platform, count]) => {
    console.log(`    ${platform}: ${count}`);
  });
}

// Check profile health
async function checkHealth() {
  await initializeManager();

  const profiles = profileManager.getAllProfiles();

  if (profiles.length === 0) {
    console.log(chalk.yellow('No profiles found.'));
    return;
  }

  const { profileIds } = await inquirer.prompt([
    {
      type: 'checkbox',
      name: 'profileIds',
      message: 'Select profiles to check:',
      choices: profiles.map(p => ({
        name: `${p.profileInfo.name} (${p.profileInfo.platform})`,
        value: p.profileInfo.id,
        checked: true
      }))
    }
  ]);

  console.log(chalk.cyan('\n🏥 Checking profile health...\n'));

  for (const profileId of profileIds) {
    const profile = profileManager.getProfile(profileId);
    if (!profile) continue;

    const spinner = ora(`Checking ${profile.profileInfo.name}...`).start();

    try {
      const health = await profileManager.checkProfileHealth(profileId);

      if (health.isHealthy) {
        spinner.succeed(chalk.green(`${profile.profileInfo.name} - Healthy`));
        console.log(`    Auth: ${health.authStatus}`);
        console.log(`    Cookies: ${health.cookiesValid ? '✅' : '❌'}`);
      } else {
        spinner.fail(chalk.red(`${profile.profileInfo.name} - Issues found`));
        health.issues?.forEach(issue => {
          console.log(chalk.yellow(`    ⚠️  ${issue}`));
        });
      }
    } catch (error) {
      spinner.fail(chalk.red(`${profile.profileInfo.name} - Check failed`));
      console.log(chalk.red(`    Error: ${error}`));
    }
  }
}

// Delete profile
async function deleteProfile() {
  await initializeManager();

  const profiles = profileManager.getAllProfiles();

  if (profiles.length === 0) {
    console.log(chalk.yellow('No profiles to delete.'));
    return;
  }

  const { profileId } = await inquirer.prompt([
    {
      type: 'list',
      name: 'profileId',
      message: 'Select profile to delete:',
      choices: profiles.map(p => ({
        name: `${p.profileInfo.name} (${p.profileInfo.platform})`,
        value: p.profileInfo.id
      }))
    }
  ]);

  const profile = profileManager.getProfile(profileId);
  if (!profile) return;

  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: chalk.red(`Delete profile "${profile.profileInfo.name}"? This cannot be undone.`),
      default: false
    }
  ]);

  if (confirm) {
    try {
      await profileManager.deleteProfile(profileId);
      console.log(chalk.green('✅ Profile deleted successfully!'));
    } catch (error) {
      console.error(chalk.red('Failed to delete profile:'), error);
    }
  }
}

// Test profile
async function testProfile() {
  await initializeManager();

  const profiles = profileManager.getActiveProfiles();

  if (profiles.length === 0) {
    console.log(chalk.yellow('No active profiles found.'));
    return;
  }

  const { profileId } = await inquirer.prompt([
    {
      type: 'list',
      name: 'profileId',
      message: 'Select profile to test:',
      choices: profiles.map(p => ({
        name: `${p.profileInfo.name} (${p.profileInfo.platform})`,
        value: p.profileInfo.id
      }))
    }
  ]);

  const spinner = ora('Testing profile...').start();

  try {
    const context = await profileManager.openProfile(profileId, 'chromium', { headless: false });
    const page = await context.newPage();

    spinner.text = 'Navigating to test page...';

    // Navigate based on platform
    const profile = profileManager.getProfile(profileId);
    if (!profile) return;

    switch (profile.profileInfo.platform) {
      case 'google':
        await page.goto('https://myaccount.google.com');
        break;
      case 'github':
        await page.goto('https://github.com');
        break;
      case 'x':
        await page.goto('https://x.com/home');
        break;
      default:
        await page.goto('https://www.hot100.ai');
    }

    spinner.succeed('Profile opened successfully!');
    console.log(chalk.cyan('\nBrowser window opened. Check if you are logged in.'));
    console.log(chalk.gray('Press Enter to close the browser...'));

    await new Promise(resolve => {
      process.stdin.once('data', resolve);
    });

    await profileManager.closeProfile(profileId);
  } catch (error) {
    spinner.fail('Test failed');
    console.error(chalk.red('Error:'), error);
  }
}

// Interactive mode
async function interactiveMode() {
  console.log(chalk.bold.cyan('🚀 Hot100.ai Session Profile Manager\n'));

  await initializeManager();

  let exit = false;

  while (!exit) {
    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: 'What would you like to do?',
        choices: [
          { name: '➕ Create new profile', value: 'create' },
          { name: '🔐 Log in to profile', value: 'login' },
          { name: '📋 List all profiles', value: 'list' },
          { name: '🏥 Check profile health', value: 'health' },
          { name: '🧪 Test profile', value: 'test' },
          { name: '🗑️  Delete profile', value: 'delete' },
          { name: '❌ Exit', value: 'exit' }
        ]
      }
    ]);

    switch (action) {
      case 'create':
        await createProfile();
        break;
      case 'login':
        await setupProfileLogin();
        break;
      case 'list':
        await listProfiles();
        break;
      case 'health':
        await checkHealth();
        break;
      case 'test':
        await testProfile();
        break;
      case 'delete':
        await deleteProfile();
        break;
      case 'exit':
        exit = true;
        break;
    }

    if (!exit) {
      console.log('\n' + '='.repeat(50) + '\n');
    }
  }

  await profileManager.closeAll();
  console.log(chalk.cyan('\nGoodbye! 👋'));
}

// Set up CLI commands
program
  .name('session-profiles')
  .description('Manage browser profiles with saved sessions (no passwords stored)')
  .version('2.0.0');

program
  .command('create')
  .description('Create a new profile')
  .action(async () => {
    await createProfile();
    process.exit(0);
  });

program
  .command('login')
  .description('Log in to a profile')
  .action(async () => {
    await setupProfileLogin();
    process.exit(0);
  });

program
  .command('list')
  .alias('ls')
  .description('List all profiles')
  .action(async () => {
    await listProfiles();
    process.exit(0);
  });

program
  .command('health')
  .description('Check profile health')
  .action(async () => {
    await checkHealth();
    process.exit(0);
  });

program
  .command('test')
  .description('Test a profile')
  .action(async () => {
    await testProfile();
    process.exit(0);
  });

program
  .command('delete')
  .alias('rm')
  .description('Delete a profile')
  .action(async () => {
    await deleteProfile();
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