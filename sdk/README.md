# Automation SDK

TypeScript/JavaScript SDK for the Automation API Service.

## Installation

```bash
npm install @automation/sdk
# or
yarn add @automation/sdk
```

## Quick Start

```typescript
import { AutomationSDK } from '@automation/sdk';

const client = new AutomationSDK({
  apiKey: 'your-api-key-here'
});

// Create a profile
const profile = await client.profiles.create({
  name: 'My Twitter Account',
  platform: 'twitter',
  credentials: {
    // Platform-specific credentials
  }
});

// Submit content
const submission = await client.submissions.create({
  profileId: profile.id,
  content: {
    title: 'Check out our new product!',
    description: 'We just launched something amazing...',
    url: 'https://example.com',
    tags: ['launch', 'product']
  }
});

// Track progress
const unsubscribe = client.submissions.track(submission.id, (update) => {
  console.log(`Progress: ${update.progress}%`);
  console.log(`Status: ${update.status}`);
});
```

## Configuration

```typescript
const client = new AutomationSDK({
  apiKey: 'your-api-key',          // Required
  apiUrl: 'https://api.custom.com', // Optional: Custom API URL
  websocketUrl: 'wss://custom.com', // Optional: Custom WebSocket URL
  timeout: 30000,                   // Optional: Request timeout in ms
  retryAttempts: 3,                // Optional: Number of retry attempts
  retryDelay: 1000                 // Optional: Delay between retries in ms
});
```

## Features

### Profile Management

```typescript
// List profiles
const profiles = await client.profiles.list({
  platform: 'twitter',
  isActive: true,
  limit: 10
});

// Get a profile
const profile = await client.profiles.get('profile-id');

// Update a profile
await client.profiles.update('profile-id', {
  name: 'Updated Name',
  metadata: { verified: true }
});

// Delete a profile
await client.profiles.delete('profile-id');

// Sync with cloud
await client.profiles.sync('profile-id');

// Import profiles
const result = await client.profiles.import([
  { name: 'Profile 1', platform: 'twitter' },
  { name: 'Profile 2', platform: 'linkedin' }
]);

// Export profiles
const exported = await client.profiles.export(['id1', 'id2']);
```

### Campaign Management

```typescript
// Create a campaign
const campaign = await client.campaigns.create({
  name: 'Product Launch Campaign',
  description: 'Launching our new feature',
  content: {
    title: 'New Feature Alert!',
    description: 'Check out what we built',
    url: 'https://example.com/feature'
  },
  platforms: [
    {
      platform: 'twitter',
      profileIds: ['profile-1', 'profile-2']
    },
    {
      platform: 'linkedin',
      profileIds: ['profile-3']
    }
  ],
  schedule: {
    type: 'scheduled',
    startTime: new Date('2024-01-15T10:00:00Z')
  }
});

// Start a campaign
await client.campaigns.start(campaign.id);

// Get campaign status
const status = await client.campaigns.status(campaign.id);
console.log(`Progress: ${status.progress}%`);
console.log(`Completed: ${status.completed}/${status.total}`);

// Get analytics
const analytics = await client.campaigns.analytics(campaign.id);
console.log(`Success Rate: ${analytics.successRate}%`);
```

### Submissions

```typescript
// Create a submission
const submission = await client.submissions.create({
  profileId: 'profile-id',
  content: {
    title: 'Hello World',
    description: 'My first post'
  }
});

// List submissions
const submissions = await client.submissions.list({
  status: 'completed',
  platform: 'twitter',
  dateFrom: new Date('2024-01-01'),
  limit: 50
});

// Get logs
const logs = await client.submissions.logs(submission.id);
logs.forEach(log => {
  console.log(`[${log.level}] ${log.message}`);
});

// Retry failed submission
await client.submissions.retry('submission-id');

// Cancel submission
await client.submissions.cancel('submission-id');
```

### Real-time Tracking

```typescript
// Track a single submission
const unsubscribe = client.submissions.track('submission-id', (update) => {
  console.log('Status:', update.status);
  console.log('Progress:', update.progress);

  if (update.status === 'completed') {
    console.log('Submission completed!');
    unsubscribe(); // Stop tracking
  }
});

// Track campaign progress
client.on('campaign-progress', (data) => {
  console.log(`Campaign ${data.campaignId}: ${data.progress}%`);
});

// Listen for connection events
client.on('connected', () => {
  console.log('Connected to WebSocket');
});

client.on('disconnected', () => {
  console.log('Disconnected from WebSocket');
});
```

### Batch Operations

```typescript
// Submit multiple items
const batchResult = await client.batch.submitMultiple([
  {
    profileId: 'profile-1',
    content: { title: 'Post 1' }
  },
  {
    profileId: 'profile-2',
    content: { title: 'Post 2' }
  }
]);

console.log(`Success: ${batchResult.successful}/${batchResult.total}`);

// Create multiple profiles
const profileBatch = await client.batch.profiles.create([
  { name: 'Profile 1', platform: 'twitter' },
  { name: 'Profile 2', platform: 'linkedin' }
]);

// Delete multiple profiles
await client.batch.profiles.delete(['id1', 'id2', 'id3']);
```

### Webhooks

```typescript
// Create a webhook
const webhook = await client.webhooks.create({
  url: 'https://your-app.com/webhook',
  events: ['submission.completed', 'submission.failed'],
  headers: {
    'X-Custom-Header': 'value'
  },
  active: true
});

// List webhooks
const webhooks = await client.webhooks.list();

// Test webhook
const testResult = await client.webhooks.test(webhook.id);
console.log('Test successful:', testResult.success);

// Delete webhook
await client.webhooks.delete(webhook.id);
```

### Analytics

```typescript
// Get usage statistics
const usage = await client.analytics.usage('30d');
console.log('Total submissions:', usage.submissions);
console.log('Total requests:', usage.requests);

// Get platform statistics
const platforms = await client.analytics.platforms();
platforms.forEach(platform => {
  console.log(`${platform.platform}: ${platform.successRate}% success rate`);
});

// Get success rate trends
const successRates = await client.analytics.successRates('7d');
console.log('Overall success rate:', successRates.overall);
successRates.trend.forEach(day => {
  console.log(`${day.date}: ${day.rate}%`);
});
```

### API Key Management

```typescript
// List API keys
const keys = await client.apiKeys.list();

// Generate new API key
const newKey = await client.apiKeys.generate('Mobile App Key');
console.log('New API Key:', newKey.key);
// Save this key securely - it won't be shown again!

// Revoke API key
await client.apiKeys.revoke('key-id');
```

## Error Handling

```typescript
try {
  const submission = await client.submissions.create({
    profileId: 'invalid-id',
    content: { title: 'Test' }
  });
} catch (error) {
  if (error.message.includes('404')) {
    console.error('Profile not found');
  } else if (error.message.includes('429')) {
    console.error('Rate limit exceeded');
  } else {
    console.error('Error:', error.message);
  }
}
```

## TypeScript Support

The SDK is written in TypeScript and provides full type definitions:

```typescript
import {
  AutomationSDK,
  Profile,
  Campaign,
  Submission,
  CreateProfileDto,
  Platform
} from '@automation/sdk';

const platform: Platform = 'twitter';

const profileData: CreateProfileDto = {
  name: 'My Profile',
  platform,
  metadata: {
    verified: true
  }
};

const profile: Profile = await client.profiles.create(profileData);
```

## Environment Variables

For security, store your API key in environment variables:

```bash
# .env
AUTOMATION_API_KEY=your-api-key-here
AUTOMATION_API_URL=https://api.custom.com # Optional
```

```typescript
const client = new AutomationSDK({
  apiKey: process.env.AUTOMATION_API_KEY!,
  apiUrl: process.env.AUTOMATION_API_URL
});
```

## Rate Limiting

The SDK automatically handles rate limiting with exponential backoff. You can configure retry behavior:

```typescript
const client = new AutomationSDK({
  apiKey: 'your-api-key',
  retryAttempts: 5,      // Max retry attempts
  retryDelay: 2000      // Initial delay between retries
});
```

## Cleanup

Always clean up resources when done:

```typescript
// Clean up WebSocket connections and event listeners
client.destroy();
```

## Examples

### React Integration

```jsx
import { useEffect, useState } from 'react';
import { AutomationSDK } from '@automation/sdk';

const client = new AutomationSDK({
  apiKey: process.env.REACT_APP_API_KEY
});

function SubmissionTracker({ submissionId }) {
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('pending');

  useEffect(() => {
    const unsubscribe = client.submissions.track(submissionId, (update) => {
      setProgress(update.progress);
      setStatus(update.status);
    });

    return () => unsubscribe();
  }, [submissionId]);

  return (
    <div>
      <p>Status: {status}</p>
      <progress value={progress} max={100} />
    </div>
  );
}
```

### Next.js API Route

```typescript
// pages/api/submit.ts
import { NextApiRequest, NextApiResponse } from 'next';
import { AutomationSDK } from '@automation/sdk';

const client = new AutomationSDK({
  apiKey: process.env.AUTOMATION_API_KEY!
});

export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    const submission = await client.submissions.create(req.body);
    res.status(200).json(submission);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
}
```

## Support

- Documentation: https://docs.automation.io
- API Reference: https://api.automation.io/docs
- Issues: https://github.com/your-org/automation-sdk/issues

## License

MIT