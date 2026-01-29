# Session-Based Profile Management (No Password Storage)

## Overview

This improved system uses Playwright's persistent browser contexts to maintain logged-in sessions without storing passwords. You manually log in once, and the session is preserved for future use.

## Key Benefits

✅ **No Password Storage** - Never store credentials in files
✅ **Manual Login** - Log in through the actual browser UI
✅ **Session Persistence** - Cookies and localStorage are preserved
✅ **2FA Support** - Works with any authentication method
✅ **Multiple Profiles** - Manage unlimited accounts
✅ **Health Monitoring** - Check if sessions are still valid

## Quick Start

### 1. Install Dependencies

```bash
npm install
npm run build
```

### 2. Create Your First Profile

```bash
# Interactive mode (recommended)
npm run dev:profiles interactive

# Or direct command
npm run dev:profiles create
```

### 3. Log In to Profile

When creating a profile or separately:

```bash
npm run dev:profiles login
```

A browser window will open:
1. Log in to your account manually
2. Complete any 2FA if required
3. Wait for successful login
4. Browser closes automatically (or press Enter)
5. Session is saved!

### 4. Use Profiles for Automation

```typescript
import { Hot100AISessionAutomation } from './src/hot100ai-session-automation';

const automation = new Hot100AISessionAutomation({
  headless: false,
  rotationType: 'round-robin',
  checkHealthBeforeUse: true
});

await automation.initialize();

// Submit projects using saved sessions
await automation.submitProject({
  title: 'My Project',
  description: 'Description',
  url: 'https://example.com'
});
```

## CLI Commands

### Interactive Mode (Recommended)

```bash
npm run profiles:interactive
```

Menu options:
- ➕ Create new profile
- 🔐 Log in to profile
- 📋 List all profiles
- 🏥 Check profile health
- 🧪 Test profile
- 🗑️ Delete profile

### Direct Commands

```bash
# Create new profile
npm run profiles:create

# Log in to existing profile
npm run profiles:login

# List all profiles
npm run profiles:list

# Check profile health
npm run profiles:health

# Test a profile
npm run profiles test

# Delete a profile
npm run profiles delete
```

## How It Works

### 1. Profile Creation
- Creates a dedicated browser data directory
- Stores profile metadata (name, platform, settings)
- No passwords are saved

### 2. Manual Login
- Opens a real browser window
- You log in manually with your credentials
- Handle 2FA, CAPTCHAs, or any security checks
- Session cookies are automatically saved

### 3. Session Persistence
- Cookies stored in browser data directory
- LocalStorage preserved
- Session remains valid for weeks/months
- Automatic detection of expired sessions

### 4. Using Profiles
- Profiles are loaded with saved sessions
- No re-authentication needed
- Automatic rotation between profiles
- Health checks ensure sessions are valid

## Profile Health Management

### Check Profile Health

```bash
npm run profiles:health
```

Health check verifies:
- Session validity
- Cookie presence
- Authentication status
- Platform-specific checks

### Automatic Health Checks

```typescript
const automation = new Hot100AISessionAutomation({
  checkHealthBeforeUse: true // Automatic health check
});
```

## Advanced Configuration

### Profile Settings

```typescript
// When creating a profile
const settings = {
  viewport: { width: 1920, height: 1080 },
  timezone: 'America/New_York',
  locale: 'en-US',
  proxy: {
    server: 'http://proxy.example.com:8080',
    bypass: ['localhost', '127.0.0.1']
  }
};
```

### Rotation Strategies

```typescript
const automation = new Hot100AISessionAutomation({
  rotationType: 'round-robin', // or 'random', 'least-used'
  maxConcurrent: 3
});
```

## File Structure

```
browser-profiles/          # Browser data directories
├── [profile-id]/         # Each profile's browser data
│   ├── Default/         # Chrome profile data
│   │   ├── Cookies      # Session cookies
│   │   ├── Local Storage/
│   │   └── ...
│   └── ...

profiles-metadata.json    # Profile information (no passwords)
```

## Security Best Practices

1. **Secure Storage**: Browser profiles contain session data - keep them secure
2. **Regular Checks**: Periodically verify sessions are still valid
3. **No Sharing**: Never share browser-profiles directory
4. **Gitignore**: Add to .gitignore:
   ```
   browser-profiles/
   profiles-metadata.json
   ```

## Troubleshooting

### Session Expired

```bash
# Re-login to profile
npm run profiles:login
```

### Profile Not Working

```bash
# Check health
npm run profiles:health

# Test profile
npm run profiles test
```

### Clean Start

```bash
# Remove all data
npm run clean

# Start fresh
npm run profiles:interactive
```

## Example: Bulk Submission

```typescript
const automation = new Hot100AISessionAutomation({
  headless: false,
  rotationType: 'round-robin',
  maxConcurrent: 2
});

await automation.initialize();

// Check all profiles health first
await automation.checkAllProfilesHealth();

// Submit multiple projects
const projects = [
  { title: 'Project 1', description: '...', url: '...' },
  { title: 'Project 2', description: '...', url: '...' },
  { title: 'Project 3', description: '...', url: '...' }
];

const results = await automation.bulkSubmit(projects);

// Results show success/failure for each project
results.forEach((success, title) => {
  console.log(`${success ? '✅' : '❌'} ${title}`);
});

await automation.close();
```

## Platform Support

Currently supports:
- ✅ Google
- ✅ X (Twitter)
- ✅ GitHub
- ✅ Facebook
- ✅ LinkedIn

Each platform has specific login detection and health checks.

## Migration from Password-Based System

If you were using the old password-based system:

1. **Export profile names** (not passwords)
2. **Create new profiles** with same names
3. **Log in manually** to each profile
4. **Delete old encrypted vaults**

## Benefits Over Password Storage

| Feature | Password System | Session System |
|---------|----------------|----------------|
| Security | Encrypted passwords | No passwords stored |
| 2FA Support | Complex implementation | Native support |
| CAPTCHA | Cannot handle | Manual handling |
| Maintenance | Update passwords | Re-login when needed |
| Trust | Requires password trust | Browser-native auth |

## FAQ

**Q: How long do sessions last?**
A: Typically weeks to months, depending on the platform's security policies.

**Q: Can I use this headless?**
A: Yes, after initial manual login, automation can run headless.

**Q: What if I have many accounts?**
A: No limit on profiles. Use rotation strategies to distribute load.

**Q: Is this more secure?**
A: Yes! No passwords are ever stored, even encrypted.

**Q: Can I move profiles between machines?**
A: Yes, copy the browser-profiles directory and profiles-metadata.json.

## Support

For issues or questions:
1. Check profile health: `npm run profiles:health`
2. Review browser console for errors
3. Ensure cookies are not blocked
4. Try re-logging in to the profile