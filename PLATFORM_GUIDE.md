# Multi-Platform Submission System Guide

A comprehensive guide for using the multi-platform submission system to automate posts across Hot100.ai, Product Hunt, Twitter/X, LinkedIn, and more.

## Table of Contents

1. [Quick Start](#quick-start)
2. [Platform Setup](#platform-setup)
3. [Profile Management](#profile-management)
4. [Campaign Management](#campaign-management)
5. [Platform-Specific Features](#platform-specific-features)
6. [Advanced Usage](#advanced-usage)
7. [Troubleshooting](#troubleshooting)

## Quick Start

### Installation

```bash
# Install dependencies
npm install

# Build the project
npm run build

# Set up environment variables
cp .env.example .env
# Edit .env with your configuration
```

### Basic Commands

```bash
# Quick submit to single platform
npm run platform:submit

# Create and launch campaign
npm run platform:campaign

# View queue status
npm run platform:queue

# Manage profiles
npm run profiles:interactive
```

## Platform Setup

### Setting Up Profiles

Each platform requires an authenticated browser profile. The system uses Playwright to maintain logged-in sessions without storing passwords.

#### Create a New Profile

```bash
npm run profiles:interactive

# Select "Create profile"
# Choose platform (google, x, facebook, linkedin)
# Name your profile
# Complete manual login when browser opens
```

#### Profile Rotation

Configure rotation strategy in `.env`:

```bash
ROTATION_TYPE=round-robin  # Options: round-robin, random, least-used
MAX_CONCURRENT=3
```

### Supabase Configuration (Optional)

For team collaboration and cloud sync:

```bash
SUPABASE_URL=your-supabase-url
SUPABASE_ANON_KEY=your-supabase-anon-key
SUPABASE_USER_EMAIL=your-email@example.com
SUPABASE_USER_PASSWORD=your-password
```

## Profile Management

### Local Profiles

Profiles are stored locally in `browser-profiles/` directory with encrypted session data.

```bash
# List all profiles
npm run profiles list

# Sync with cloud
npm run profiles:sync

# Upload to cloud
npm run profiles:upload
```

### Cloud Profiles (Team Features)

Share profiles with your team using Supabase:

```bash
# Create organization
npm run cloud:org:create

# Add team member
npm run cloud:org:add

# Share profile
npm run cloud:share
```

## Campaign Management

### Creating a Campaign

Campaigns coordinate submissions across multiple platforms with scheduling and templating.

#### Interactive Campaign Creation

```bash
npm run platform:campaign
```

Follow the prompts to:
1. Name your campaign
2. Enter content details
3. Select target platforms
4. Configure timing (immediate, scheduled, staggered)
5. Launch campaign

#### Campaign Types

**1. Immediate Launch**
- Posts to all platforms as soon as possible
- Respects rate limits

**2. Scheduled Launch**
- Set specific date/time for launch
- Ideal for Product Hunt (12:01 AM PST)

**3. Staggered Release**
- Delays between platform posts
- Maximizes exposure over time

### Monitoring Campaigns

```bash
# List all campaigns
npm run platform:campaigns

# View queue status
npm run platform:queue
```

## Platform-Specific Features

### Hot100.ai

**Features:**
- AI product submissions
- Google OAuth authentication
- Category selection
- Tag support

**Best Practices:**
- Submit during peak hours (9 AM - 5 PM PST)
- Include compelling description
- Add relevant AI/tech tags

**Rate Limits:**
- 10 submissions per day

### Product Hunt

**Features:**
- Scheduled launches
- Gallery images (up to 5)
- Topic selection (max 3)
- Hunter profiles

**Best Practices:**
- Schedule for 12:01 AM PST
- Prepare high-quality gallery images
- Craft compelling 60-character tagline
- Choose relevant topics

**Rate Limits:**
- 1 product per day

### Twitter/X

**Features:**
- Single tweets
- Thread support
- Media attachments (up to 4 images)
- Hashtag optimization

**Best Practices:**
- Use threads for detailed explanations
- Include visuals for higher engagement
- Optimal posting times: 9 AM, 12 PM, 5 PM

**Rate Limits:**
- 300 posts per 3 hours
- 50 posts per hour

### LinkedIn

**Features:**
- Posts and articles
- Professional formatting
- Media support (up to 9 images)
- Visibility controls

**Best Practices:**
- Professional tone
- Long-form articles for thought leadership
- Post during business hours
- Use relevant professional hashtags

**Rate Limits:**
- 100 posts per day

## Advanced Usage

### Content Templates

Templates automatically adapt content for each platform:

```javascript
// Example template configuration
{
  "product-launch": {
    "platforms": ["producthunt", "hot100ai"],
    "fields": {
      "title": { "maxLength": 60 },
      "tagline": { "maxLength": 60 },
      "description": { "maxLength": 500 }
    }
  }
}
```

### Platform Overrides

Customize content per platform:

```javascript
const content = {
  title: "My Product",
  description: "Product description",
  platformOverrides: {
    twitter: {
      content: "🚀 Launching My Product! Check it out 👇"
    },
    linkedin: {
      content: "Excited to announce the launch of My Product..."
    }
  }
};
```

### Queue Management

```javascript
// Priority levels (1-10, higher = more priority)
HIGH_PRIORITY = 8-10    // Immediate/urgent
MEDIUM_PRIORITY = 4-7   // Normal submissions
LOW_PRIORITY = 1-3      // Background/scheduled
```

### API Integration

Use the orchestrator programmatically:

```javascript
import { SubmissionOrchestrator } from './services/submission-orchestrator';
import { Hot100AIAdapter } from './adapters/hot100ai-adapter';

const orchestrator = new SubmissionOrchestrator(profileManager);
orchestrator.registerPlatform(new Hot100AIAdapter());

// Submit content
const job = await orchestrator.addJob(
  'hot100ai',
  content,
  profileId
);
```

## Troubleshooting

### Common Issues

#### Authentication Failed

**Problem:** "Not authenticated - please login first"

**Solution:**
1. Re-authenticate the profile:
   ```bash
   npm run profiles:interactive
   # Select "Log in to profile"
   ```
2. Complete manual login when browser opens
3. Session will be saved automatically

#### Rate Limit Exceeded

**Problem:** "Rate limit exceeded"

**Solution:**
1. Wait for rate limit reset
2. Use profile rotation to distribute load
3. Check platform-specific limits in documentation

#### Session Expired

**Problem:** Profile status shows "needs-login"

**Solution:**
1. Profiles auto-expire after 30 days
2. Re-authenticate using profile manager
3. Enable cloud sync for backup

#### Submission Failed

**Problem:** Generic submission failure

**Debug Steps:**
1. Check browser automation:
   ```bash
   BROWSER_HEADLESS=false npm run platform:submit
   ```
2. Verify content validation
3. Check network connectivity
4. Review platform-specific requirements

### Debug Mode

Enable detailed logging:

```bash
# In .env
BROWSER_HEADLESS=false
BROWSER_SLOWMO=1000
DEBUG=true
```

### Platform Status

Check platform availability:

```bash
# Monitor API endpoints
npm run monitor
```

## Best Practices

### Content Strategy

1. **Adapt for Each Platform**
   - Twitter: Concise, hashtag-optimized
   - LinkedIn: Professional, detailed
   - Product Hunt: Feature-focused
   - Hot100.ai: Technical specifications

2. **Timing Optimization**
   - Product Hunt: 12:01 AM PST
   - Twitter: Peak engagement hours
   - LinkedIn: Business hours
   - Hot100.ai: Weekday mornings

3. **Media Guidelines**
   - Product Hunt: High-quality screenshots
   - Twitter: Eye-catching visuals
   - LinkedIn: Professional graphics
   - Hot100.ai: Product demos

### Security

1. **Never Store Passwords**
   - System uses session persistence
   - Passwords never saved

2. **Encryption**
   - Session data encrypted with AES-256-GCM
   - Set strong `ENCRYPTION_KEY` in `.env`

3. **Access Control**
   - Use Supabase RLS for team features
   - Implement organization-based sharing

### Performance

1. **Profile Rotation**
   - Distribute load across profiles
   - Prevent single-point failures

2. **Queue Optimization**
   - Set appropriate priorities
   - Use staggered releases

3. **Rate Limit Management**
   - Monitor usage per profile
   - Implement backoff strategies

## Support

For issues and feature requests:
- Create an issue on GitHub
- Check existing documentation
- Review platform-specific guides

## License

MIT License - See LICENSE file for details