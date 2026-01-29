# Profile Management System for Hot100.ai Automation

## Overview

The profile management system allows you to manage multiple Google/X accounts for automated submissions to Hot100.ai. It includes secure credential storage, session persistence, and intelligent profile rotation.

## Features

- 🔐 **Secure Credential Storage**: AES-256-GCM encryption for passwords
- 👥 **Multi-Profile Support**: Manage unlimited Google, X, and GitHub accounts
- 🔄 **Smart Rotation**: Multiple rotation strategies (round-robin, random, weighted, least-used)
- 💾 **Session Persistence**: Save and restore browser sessions
- 🚀 **Concurrent Submissions**: Submit multiple projects simultaneously
- 🛡️ **Rate Limit Protection**: Automatic cooldown and retry logic
- 🔑 **2FA Support**: TOTP authentication for accounts with 2FA
- 🌐 **Proxy Support**: Configure per-profile proxy settings
- 🎭 **Browser Fingerprinting**: Customize browser fingerprints per profile

## Installation

```bash
# Install dependencies
npm install

# Build TypeScript files
npm run build:all
```

## Quick Start

### 1. Create Your First Profile

```bash
# Interactive mode
npm run dev:profiles interactive

# Or direct command
npm run dev:profiles add
```

You'll be prompted for:
- Profile name
- Platform (Google/X/GitHub)
- Email/username
- Password
- 2FA secret (if enabled)
- Proxy settings (optional)

### 2. List All Profiles

```bash
npm run dev:profiles list
```

### 3. Submit with Multiple Profiles

```typescript
import { Hot100AIMultiProfileSubmitter } from './src/hot100ai-automation-multi';

const submitter = new Hot100AIMultiProfileSubmitter({
  masterPassword: 'your-secure-password',
  rotationStrategy: {
    type: 'round-robin',
    cooldownMinutes: 30
  },
  maxConcurrent: 3,
  browserOptions: {
    headless: false
  }
});

await submitter.initialize();

// Submit projects with automatic profile rotation
const results = await submitter.bulkSubmit([
  {
    title: 'Project 1',
    description: 'Description 1',
    url: 'https://project1.com'
  },
  {
    title: 'Project 2',
    description: 'Description 2',
    url: 'https://project2.com'
  }
]);
```

## Profile Management CLI

### Available Commands

```bash
# Add new profile
npm run profiles add

# List all profiles
npm run profiles list

# Delete a profile
npm run profiles delete

# Test profile authentication
npm run profiles test

# Export profiles (without passwords)
npm run profiles export

# Change master password
npm run profiles change-password

# Clean up expired sessions
npm run profiles cleanup

# Interactive mode (recommended)
npm run profiles interactive
```

### Interactive Mode

The interactive mode provides a user-friendly menu:

```
Hot100.ai Profile Manager - Interactive Mode

? What would you like to do?
  📝 Add new profile
  📋 List all profiles
  🧪 Test a profile
  🗑️  Delete a profile
  📤 Export profiles
  🔑 Change master password
  🧹 Clean up sessions
  ❌ Exit
```

## Rotation Strategies

### Round Robin
Cycles through profiles in order:
```typescript
{
  type: 'round-robin',
  cooldownMinutes: 30,
  maxRequestsPerProfile: 10
}
```

### Random
Randomly selects from available profiles:
```typescript
{
  type: 'random',
  cooldownMinutes: 15
}
```

### Weighted
Assigns different weights to profiles:
```typescript
{
  type: 'weighted',
  weights: {
    'profile-id-1': 3,  // 3x more likely
    'profile-id-2': 1,
    'profile-id-3': 2   // 2x more likely
  }
}
```

### Least Used
Prioritizes profiles with lowest usage count:
```typescript
{
  type: 'least-used',
  cooldownMinutes: 20
}
```

## Security

### Encryption Details
- **Algorithm**: AES-256-GCM
- **Key Derivation**: PBKDF2 with 100,000 iterations
- **Salt**: 64-byte random salt per vault
- **Authentication**: GCM provides built-in authentication

### Best Practices
1. Use a strong master password (minimum 12 characters)
2. Never commit `.profiles-vault` or `.profile-sessions` directories
3. Regularly rotate credentials
4. Use 2FA when available
5. Set appropriate cooldown periods

### Backup & Recovery

```bash
# Export encrypted backup
npm run profiles export

# The vault creates automatic backups in:
# .profiles-vault/backup/
```

## Advanced Usage

### Custom Browser Fingerprints

```typescript
const profile = await profileManager.createProfile(
  'Custom Profile',
  'google',
  credentials,
  {
    fingerprint: {
      webgl: false,
      canvas: false,
      hardwareConcurrency: 4,
      deviceMemory: 8,
      plugins: ['Chrome PDF Plugin', 'Chrome PDF Viewer']
    }
  }
);
```

### Proxy Configuration

```typescript
const profile = await profileManager.createProfile(
  'Proxy Profile',
  'google',
  credentials,
  {
    proxy: {
      server: 'http://proxy.example.com:8080',
      username: 'proxyuser',
      password: 'proxypass',
      bypass: ['localhost', '127.0.0.1']
    }
  }
);
```

### Session Management

```typescript
// Save session after successful login
await contextFactory.saveSession(profileId);

// Load session on next use
const session = await profileManager.loadSession(profileId);

// Clean expired sessions
const cleaned = await profileManager.cleanupExpiredSessions();
```

### Profile Validation

```typescript
// Validate all profiles
const results = await submitter.validateProfiles();

results.forEach((isValid, profileId) => {
  console.log(`Profile ${profileId}: ${isValid ? '✅' : '❌'}`);
});
```

## Environment Variables

Create a `.env` file:

```env
# Master password for vault
VAULT_PASSWORD=your-secure-master-password

# Optional: Default browser options
BROWSER_HEADLESS=false
BROWSER_SLOWMO=100

# Optional: Default rotation strategy
ROTATION_TYPE=round-robin
ROTATION_COOLDOWN=30

# Optional: Concurrency limits
MAX_CONCURRENT=3
```

## Troubleshooting

### Common Issues

1. **Authentication Fails**
   - Verify credentials are correct
   - Check if 2FA is enabled but not configured
   - Test profile individually: `npm run profiles test`

2. **Session Expires**
   - Run cleanup: `npm run profiles cleanup`
   - Re-authenticate affected profiles

3. **Rate Limiting**
   - Increase cooldown period
   - Reduce concurrent submissions
   - Use weighted strategy to distribute load

4. **Proxy Issues**
   - Test proxy connection separately
   - Verify proxy credentials
   - Check bypass list for local resources

### Debug Mode

Enable detailed logging:

```typescript
const submitter = new Hot100AIMultiProfileSubmitter({
  // ... other config
  debug: true,
  logLevel: 'verbose'
});
```

## File Structure

```
.profiles-vault/          # Encrypted credentials
  ├── .salt              # Master key salt
  ├── *.json            # Encrypted profile files
  └── backup/           # Automatic backups

.profile-sessions/       # Browser sessions
  ├── *.session.json    # Session data per profile
  └── cookies/          # Cookie storage

browser-profiles/        # Browser data directories
  └── [profile-id]/     # Persistent browser data
```

## API Reference

### ProfileManager

```typescript
class ProfileManager {
  // Initialize with master password
  initialize(masterPassword: string): Promise<void>

  // Create new profile
  createProfile(
    name: string,
    platform: 'google' | 'x' | 'github',
    credentials: ProfileCredentials,
    settings?: ProfileSettings
  ): Promise<Profile>

  // Get next profile based on strategy
  getNextProfile(
    strategy: ProfileRotationStrategy,
    platform?: string
  ): Promise<Profile | null>

  // Set profile status
  setProfileStatus(
    profileId: string,
    status: 'active' | 'inactive' | 'suspended' | 'rate_limited'
  ): Promise<void>

  // Validate all profiles
  validateProfiles(
    validator: (profile: Profile) => Promise<boolean>
  ): Promise<Map<string, boolean>>
}
```

### BrowserContextFactory

```typescript
class BrowserContextFactory {
  // Create context for profile
  createContext(
    profile: Profile,
    options?: BrowserContextOptions
  ): Promise<BrowserContext>

  // Save current session
  saveSession(profileId: string): Promise<void>

  // Handle authentication
  handleAuthentication(
    page: Page,
    profile: Profile,
    platform: 'google' | 'x' | 'github'
  ): Promise<boolean>

  // Close all contexts
  closeAll(): Promise<void>
}
```

## License

MIT