#!/usr/bin/env node

/**
 * CLI for managing profiles
 */

import { Command } from 'commander';
import * as inquirer from 'inquirer';
import * as chalk from 'chalk';
import * as Table from 'cli-table3';
import { ProfileManager } from '../services/profile-manager';
import { CredentialVault } from '../services/credential-vault';
import { ProfileCredentials } from '../types/profile.types';
import * as fs from 'fs/promises';
import * as path from 'path';

const program = new Command();
let profileManager: ProfileManager;

// Initialize profile manager with password
async function initializeManager(): Promise<void> {
  if (profileManager) return;

  const { password } = await inquirer.prompt([
    {
      type: 'password',
      name: 'password',
      message: 'Enter master password:',
      mask: '*'
    }
  ]);

  profileManager = new ProfileManager();
  await profileManager.initialize(password);
}

// Add new profile
async function addProfile() {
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
      choices: ['google', 'x', 'github']
    },
    {
      type: 'input',
      name: 'email',
      message: 'Email/Username:',
      validate: (input) => input.length > 0 || 'Email is required'
    },
    {
      type: 'password',
      name: 'password',
      message: 'Password:',
      mask: '*',
      validate: (input) => input.length > 0 || 'Password is required'
    },
    {
      type: 'confirm',
      name: 'has2FA',
      message: 'Does this account have 2FA enabled?',
      default: false
    }
  ]);

  const credentials: ProfileCredentials = {
    email: answers.email,
    password: answers.password
  };

  if (answers.has2FA) {
    const { totpSecret } = await inquirer.prompt([
      {
        type: 'password',
        name: 'totpSecret',
        message: 'Enter TOTP secret (base32):',
        mask: '*'
      }
    ]);
    credentials.totpSecret = totpSecret;
  }

  // Optional: Add proxy settings
  const { useProxy } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'useProxy',
      message: 'Configure proxy settings?',
      default: false
    }
  ]);

  let settings: any = {};

  if (useProxy) {
    const proxyAnswers = await inquirer.prompt([
      {
        type: 'input',
        name: 'server',
        message: 'Proxy server (e.g., http://proxy.example.com:8080):'
      },
      {
        type: 'input',
        name: 'username',
        message: 'Proxy username (optional):'
      },
      {
        type: 'password',
        name: 'password',
        message: 'Proxy password (optional):',
        mask: '*'
      }
    ]);

    if (proxyAnswers.server) {
      settings.proxy = {
        server: proxyAnswers.server,
        username: proxyAnswers.username || undefined,
        password: proxyAnswers.password || undefined
      };
    }
  }

  try {
    const profile = await profileManager.createProfile(
      answers.name,
      answers.platform,
      credentials,
      Object.keys(settings).length > 0 ? settings : undefined
    );

    console.log(chalk.green(`✅ Profile "${profile.metadata.name}" created successfully!`));
    console.log(chalk.gray(`Profile ID: ${profile.metadata.id}`));
  } catch (error) {
    console.error(chalk.red('Failed to create profile:'), error);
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
    head: ['Name', 'Platform', 'Status', 'Email', 'Last Used', 'Usage Count'],
    colWidths: [20, 10, 12, 25, 20, 12]
  });

  profiles.forEach(profile => {
    table.push([
      profile.metadata.name,
      profile.metadata.platform,
      profile.metadata.status === 'active'
        ? chalk.green(profile.metadata.status)
        : chalk.yellow(profile.metadata.status),
      profile.credentials.email,
      profile.metadata.lastUsed
        ? new Date(profile.metadata.lastUsed).toLocaleDateString()
        : 'Never',
      profile.metadata.usageCount.toString()
    ]);
  });

  console.log(table.toString());

  // Show statistics
  const stats = profileManager.getStatistics();
  console.log('\n' + chalk.bold('Statistics:'));
  console.log(`  Total profiles: ${stats.total}`);
  console.log(`  Active: ${stats.byStatus.active || 0}`);
  console.log(`  With sessions: ${stats.withSessions}`);
}

// Delete a profile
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
        name: `${p.metadata.name} (${p.metadata.platform}) - ${p.credentials.email}`,
        value: p.metadata.id
      }))
    }
  ]);

  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: chalk.red('Are you sure you want to delete this profile? This action cannot be undone.'),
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

// Test a profile
async function testProfile() {
  await initializeManager();

  const profiles = profileManager.getAllProfiles();

  if (profiles.length === 0) {
    console.log(chalk.yellow('No profiles to test.'));
    return;
  }

  const { profileId } = await inquirer.prompt([
    {
      type: 'list',
      name: 'profileId',
      message: 'Select profile to test:',
      choices: profiles.map(p => ({
        name: `${p.metadata.name} (${p.metadata.platform}) - ${p.credentials.email}`,
        value: p.metadata.id
      }))
    }
  ]);

  console.log(chalk.cyan('Testing profile authentication...'));

  // Import the multi-profile submitter for testing
  const { Hot100AIMultiProfileSubmitter } = await import('../hot100ai-automation-multi');

  const submitter = new Hot100AIMultiProfileSubmitter({
    masterPassword: process.env.VAULT_PASSWORD || '',
    rotationStrategy: { type: 'round-robin' },
    browserOptions: { headless: false }
  });

  try {
    await submitter.initialize();

    // Test specific profile
    const testProject = {
      title: 'Test Project',
      description: 'This is a test',
      url: 'https://example.com'
    };

    console.log(chalk.cyan('Attempting to authenticate and navigate to submission page...'));

    const success = await submitter.submitWithSpecificProfile(profileId, testProject);

    if (success) {
      console.log(chalk.green('✅ Profile test successful! Authentication works.'));
    } else {
      console.log(chalk.red('❌ Profile test failed. Check credentials.'));
    }

    await submitter.close();
  } catch (error) {
    console.error(chalk.red('Test failed:'), error);
  }
}

// Export profiles
async function exportProfiles() {
  await initializeManager();

  const { path: exportPath } = await inquirer.prompt([
    {
      type: 'input',
      name: 'path',
      message: 'Export file path:',
      default: `profiles-export-${Date.now()}.json`
    }
  ]);

  try {
    await profileManager.exportProfiles(exportPath);
    console.log(chalk.green(`✅ Profiles exported to ${exportPath}`));
    console.log(chalk.yellow('Note: Exported file does not contain passwords for security.'));
  } catch (error) {
    console.error(chalk.red('Export failed:'), error);
  }
}

// Change master password
async function changeMasterPassword() {
  const vault = new CredentialVault();

  const { currentPassword } = await inquirer.prompt([
    {
      type: 'password',
      name: 'currentPassword',
      message: 'Enter current master password:',
      mask: '*'
    }
  ]);

  const { newPassword, confirmPassword } = await inquirer.prompt([
    {
      type: 'password',
      name: 'newPassword',
      message: 'Enter new master password:',
      mask: '*',
      validate: (input) => input.length >= 8 || 'Password must be at least 8 characters'
    },
    {
      type: 'password',
      name: 'confirmPassword',
      message: 'Confirm new master password:',
      mask: '*'
    }
  ]);

  if (newPassword !== confirmPassword) {
    console.error(chalk.red('Passwords do not match!'));
    return;
  }

  try {
    await vault.changeMasterPassword(currentPassword, newPassword);
    console.log(chalk.green('✅ Master password changed successfully!'));
  } catch (error) {
    console.error(chalk.red('Failed to change password:'), error);
  }
}

// Clean up expired sessions
async function cleanupSessions() {
  await initializeManager();

  const cleaned = await profileManager.cleanupExpiredSessions();
  console.log(chalk.green(`✅ Cleaned up ${cleaned} expired sessions.`));
}

// Set up CLI commands
program
  .name('profile-cli')
  .description('CLI for managing Hot100.ai automation profiles')
  .version('1.0.0');

program
  .command('add')
  .description('Add a new profile')
  .action(addProfile);

program
  .command('list')
  .alias('ls')
  .description('List all profiles')
  .action(listProfiles);

program
  .command('delete')
  .alias('rm')
  .description('Delete a profile')
  .action(deleteProfile);

program
  .command('test')
  .description('Test a profile authentication')
  .action(testProfile);

program
  .command('export')
  .description('Export profiles (without passwords)')
  .action(exportProfiles);

program
  .command('change-password')
  .description('Change master password')
  .action(changeMasterPassword);

program
  .command('cleanup')
  .description('Clean up expired sessions')
  .action(cleanupSessions);

// Interactive mode
program
  .command('interactive')
  .alias('i')
  .description('Run in interactive mode')
  .action(async () => {
    console.log(chalk.bold.cyan('Hot100.ai Profile Manager - Interactive Mode\n'));

    await initializeManager();

    let exit = false;

    while (!exit) {
      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: 'What would you like to do?',
          choices: [
            { name: '📝 Add new profile', value: 'add' },
            { name: '📋 List all profiles', value: 'list' },
            { name: '🧪 Test a profile', value: 'test' },
            { name: '🗑️  Delete a profile', value: 'delete' },
            { name: '📤 Export profiles', value: 'export' },
            { name: '🔑 Change master password', value: 'password' },
            { name: '🧹 Clean up sessions', value: 'cleanup' },
            { name: '❌ Exit', value: 'exit' }
          ]
        }
      ]);

      switch (action) {
        case 'add':
          await addProfile();
          break;
        case 'list':
          await listProfiles();
          break;
        case 'test':
          await testProfile();
          break;
        case 'delete':
          await deleteProfile();
          break;
        case 'export':
          await exportProfiles();
          break;
        case 'password':
          await changeMasterPassword();
          break;
        case 'cleanup':
          await cleanupSessions();
          break;
        case 'exit':
          exit = true;
          break;
      }

      if (!exit) {
        console.log('\n' + '='.repeat(50) + '\n');
      }
    }

    console.log(chalk.cyan('\nGoodbye!'));
  });

// Parse command line arguments
program.parse(process.argv);

// Show help if no command provided
if (!process.argv.slice(2).length) {
  program.outputHelp();
}