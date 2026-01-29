# Multi-Platform Submission System Architecture

## Overview

A comprehensive automation platform for submitting projects, products, and content across multiple platforms including product launch sites (Product Hunt, Hot100.ai), social media (X/Twitter, Facebook, LinkedIn), and other marketing channels.

## Core Design Principles

1. **Plugin Architecture** - Each platform is a plugin with standardized interfaces
2. **Content Adaptation** - Smart templates adapt content for each platform's requirements
3. **Profile Federation** - Manage multiple accounts across different platforms
4. **Campaign-Based** - Organize submissions into campaigns for coordinated launches
5. **Queue & Scheduling** - Intelligent scheduling with rate limiting and optimal timing
6. **Analytics Driven** - Track performance across all platforms
7. **Extensible** - Easy to add new platforms without changing core code

## System Architecture

```
┌─────────────────────────────────────────────────────────────┐
│                         CLI / Web UI                         │
├─────────────────────────────────────────────────────────────┤
│                      Campaign Manager                        │
│  • Create campaigns                                         │
│  • Schedule submissions                                     │
│  • Track performance                                        │
├─────────────────────────────────────────────────────────────┤
│                    Submission Orchestrator                   │
│  • Queue management                                         │
│  • Rate limiting                                           │
│  • Retry logic                                             │
│  • Profile rotation                                        │
├─────────────────────────────────────────────────────────────┤
│                     Platform Adapter Layer                   │
├────────┬────────┬────────┬────────┬────────┬──────────────┤
│Product │  Hot   │   X/   │Facebook│LinkedIn│   Custom     │
│ Hunt   │ 100.ai │Twitter │        │        │  Plugins     │
├────────┴────────┴────────┴────────┴────────┴──────────────┤
│                      Profile Manager                         │
│  • Session management                                       │
│  • Authentication                                           │
│  • Profile health                                           │
├─────────────────────────────────────────────────────────────┤
│                    Content Engine                           │
│  • Templates                                               │
│  • Transformations                                         │
│  • Media handling                                          │
├─────────────────────────────────────────────────────────────┤
│                 Data Layer (Supabase)                       │
│  • Campaigns                                               │
│  • Submissions                                             │
│  • Analytics                                               │
│  • Profiles                                                │
└─────────────────────────────────────────────────────────────┘
```

## Component Details

### 1. Platform Adapter Interface

Each platform implements this interface:

```typescript
interface PlatformAdapter {
  // Platform metadata
  platformId: string;
  platformName: string;
  platformType: 'product-launch' | 'social-media' | 'community' | 'custom';

  // Capabilities
  capabilities: {
    supportsScheduling: boolean;
    supportsMedia: boolean;
    supportsThreads: boolean;
    requiresApproval: boolean;
    maxContentLength?: number;
    supportedMediaTypes?: string[];
  };

  // Authentication
  authenticate(profile: Profile): Promise<boolean>;
  validateSession(profile: Profile): Promise<boolean>;

  // Submission
  submit(content: Content, profile: Profile): Promise<SubmissionResult>;

  // Platform-specific
  getRequiredFields(): ContentField[];
  validateContent(content: Content): ValidationResult;
  transformContent(content: Content): Promise<TransformedContent>;
}
```

### 2. Content Management

```typescript
interface Content {
  // Core fields (used by all platforms)
  title: string;
  description: string;
  url?: string;

  // Media
  images?: MediaAsset[];
  videos?: MediaAsset[];

  // Platform-specific overrides
  platformOverrides?: {
    [platformId: string]: {
      title?: string;
      description?: string;
      customFields?: Record<string, any>;
    };
  };

  // Metadata
  tags?: string[];
  category?: string;
  language?: string;
}

interface ContentTemplate {
  id: string;
  name: string;
  platforms: string[];
  fields: TemplateField[];
  transformations: ContentTransformation[];
}
```

### 3. Campaign System

```typescript
interface Campaign {
  id: string;
  name: string;
  description: string;

  // Content
  content: Content;
  templates: ContentTemplate[];

  // Targeting
  platforms: PlatformTarget[];
  profiles: ProfileAssignment[];

  // Scheduling
  schedule: {
    type: 'immediate' | 'scheduled' | 'staggered';
    startTime?: Date;
    platformDelays?: { [platformId: string]: number };
  };

  // Status
  status: 'draft' | 'scheduled' | 'running' | 'completed';
  submissions: Submission[];
}

interface PlatformTarget {
  platformId: string;
  enabled: boolean;
  config?: Record<string, any>;
  profileIds: string[];
}
```

### 4. Submission Queue

```typescript
interface SubmissionQueue {
  // Queue management
  add(job: SubmissionJob): Promise<void>;
  process(): Promise<void>;

  // Priority and scheduling
  setPriority(jobId: string, priority: number): Promise<void>;
  schedule(job: SubmissionJob, time: Date): Promise<void>;

  // Rate limiting
  getRateLimit(platformId: string, profileId: string): RateLimit;

  // Monitoring
  getStatus(): QueueStatus;
  getJobs(filter?: JobFilter): SubmissionJob[];
}

interface SubmissionJob {
  id: string;
  campaignId: string;
  platformId: string;
  profileId: string;
  content: Content;

  // Scheduling
  scheduledTime?: Date;
  priority: number;

  // Status
  status: 'pending' | 'processing' | 'completed' | 'failed';
  attempts: number;
  lastError?: string;
}
```

### 5. Profile Federation

```typescript
interface ProfileFederation {
  id: string;
  name: string;

  // Platform profiles
  profiles: {
    [platformId: string]: Profile[];
  };

  // Assignment rules
  defaultProfile?: { [platformId: string]: string };
  rotationStrategy?: RotationStrategy;
}
```

## Platform Implementations

### Product Hunt Adapter

- **Features**: Product launches, comments, upvotes
- **Requirements**: Hunter account, product details, gallery images
- **Scheduling**: Specific launch time (usually 12:01 AM PST)
- **Rate Limits**: One product per day

### Hot100.ai Adapter

- **Features**: AI product submissions, voting system
- **Requirements**: Google OAuth, product URL, description
- **Scheduling**: Anytime submission
- **Rate Limits**: Platform-specific

### X/Twitter Adapter

- **Features**: Posts, threads, media, polls
- **Requirements**: Account credentials, API access
- **Scheduling**: Optimal timing analysis
- **Rate Limits**: 300 posts/3 hours

### Facebook Adapter

- **Features**: Posts, pages, groups, marketplace
- **Requirements**: Page access tokens
- **Scheduling**: Built-in scheduling API
- **Rate Limits**: Platform-specific

### LinkedIn Adapter

- **Features**: Posts, articles, company updates
- **Requirements**: OAuth tokens
- **Scheduling**: Professional hours optimization
- **Rate Limits**: Platform-specific

## Workflow Examples

### 1. Product Launch Campaign

```yaml
Campaign: "Launch MyApp"
Platforms:
  - ProductHunt:
      schedule: "2024-01-15 00:01 PST"
      profile: "main_hunter"
  - Hot100.ai:
      schedule: "immediate"
      profiles: ["profile1", "profile2"] # rotation
  - Twitter:
      schedule: "staggered"
      content: "thread"
      profiles: ["twitter_main", "twitter_support"]
  - LinkedIn:
      schedule: "+1 day"
      type: "article"
      profile: "company_page"
```

### 2. Social Media Campaign

```yaml
Campaign: "Weekly Update"
Platforms:
  - Twitter:
      type: "thread"
      media: true
      profiles: ["account1", "account2"]
  - Facebook:
      pages: ["page1", "page2"]
      groups: ["group1"]
  - LinkedIn:
      type: "post"
      profile: "personal"
```

## Database Schema

### Core Tables

```sql
-- Campaigns
campaigns (
  id, name, description, content, status,
  created_at, updated_at, user_id
)

-- Platform configurations
platforms (
  id, name, type, config, capabilities,
  created_at, updated_at
)

-- Submissions
submissions (
  id, campaign_id, platform_id, profile_id,
  content, status, submitted_at, response,
  metrics, created_at, updated_at
)

-- Profiles (extended)
profiles (
  id, platform_id, name, session_data,
  health_status, last_used, usage_count,
  rate_limit_reset, created_at, updated_at
)

-- Templates
content_templates (
  id, name, platforms, fields,
  transformations, created_at, updated_at
)

-- Queue
submission_queue (
  id, job_data, status, priority,
  scheduled_time, attempts, last_error,
  created_at, updated_at
)

-- Analytics
analytics (
  id, submission_id, platform_id,
  impressions, engagements, clicks,
  custom_metrics, tracked_at
)
```

## API Design

### RESTful Endpoints

```
POST   /api/campaigns                 # Create campaign
GET    /api/campaigns                 # List campaigns
GET    /api/campaigns/:id            # Get campaign
PUT    /api/campaigns/:id            # Update campaign
POST   /api/campaigns/:id/launch     # Launch campaign
POST   /api/campaigns/:id/schedule   # Schedule campaign

GET    /api/platforms                 # List platforms
GET    /api/platforms/:id/fields     # Get required fields

POST   /api/profiles                  # Add profile
GET    /api/profiles                  # List profiles
POST   /api/profiles/:id/authenticate # Manual auth
GET    /api/profiles/:id/health      # Check health

GET    /api/submissions               # List submissions
GET    /api/submissions/:id          # Get submission
POST   /api/submissions/:id/retry    # Retry failed

GET    /api/analytics/campaigns/:id  # Campaign analytics
GET    /api/analytics/platforms      # Platform analytics
```

### WebSocket Events

```
campaign.created
campaign.launched
campaign.completed

submission.queued
submission.processing
submission.completed
submission.failed

profile.authenticated
profile.expired

analytics.updated
```

## Configuration

### Platform Configuration

```yaml
platforms:
  product_hunt:
    enabled: true
    api_endpoint: "https://api.producthunt.com/v2"
    rate_limits:
      posts: 1/day
      comments: 50/day
    optimal_time: "00:01 PST"

  twitter:
    enabled: true
    api_version: "v2"
    rate_limits:
      posts: 300/3h
      media: 100/3h
    optimal_times: ["09:00", "12:00", "17:00"]

  hot100ai:
    enabled: true
    base_url: "https://hot100.ai"
    rate_limits:
      submissions: 10/day
```

### Content Templates

```yaml
templates:
  product_launch:
    platforms: [product_hunt, hot100ai, twitter]
    fields:
      - name: title
        max_length: { product_hunt: 60, twitter: 280 }
      - name: tagline
        platform: product_hunt
        max_length: 60
      - name: description
        transform: markdown_to_html

  social_announcement:
    platforms: [twitter, facebook, linkedin]
    variations:
      twitter: "🚀 {title}\n\n{short_description}\n\n{url}"
      facebook: "{title}\n\n{full_description}\n\n{url}"
      linkedin: "{professional_title}\n\n{detailed_description}"
```

## Security Considerations

1. **Session Encryption**: All session data encrypted at rest
2. **API Keys**: Stored in secure vault, never in code
3. **Rate Limiting**: Respect platform limits to avoid bans
4. **Profile Isolation**: Each profile runs in isolated context
5. **Audit Logging**: All actions logged for compliance

## Monitoring & Analytics

### Key Metrics

- **Campaign Performance**: Success rate, reach, engagement
- **Platform Health**: API availability, rate limit usage
- **Profile Health**: Session validity, last successful use
- **Queue Performance**: Processing time, failure rate

### Alerting

- Campaign failures
- Profile authentication issues
- Rate limit approaching
- Platform API changes detected

## Future Enhancements

1. **AI Content Generation**: Use LLMs to adapt content
2. **A/B Testing**: Test different content variations
3. **Sentiment Analysis**: Monitor response sentiment
4. **Competitive Analysis**: Track competitor launches
5. **API Aggregation**: Unified API for all platforms
6. **Mobile App**: iOS/Android management apps
7. **Webhook Integration**: Connect with other tools
8. **Browser Extension**: Quick submission from any page