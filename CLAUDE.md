# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

This is a **multi-platform automation system** for submitting content, products, and campaigns across various platforms (Product Hunt, Hot100.ai, Twitter/X, LinkedIn, Facebook). The system consists of:

1. **CLI Tools** - Node.js/TypeScript command-line interfaces for profile management and submissions
2. **API Service** - Express-based REST API with WebSocket support for real-time updates
3. **Automation SDK** - TypeScript/JavaScript SDK for programmatic access
4. **Browser Extension** - Chrome extension for assisted submissions
5. **Platform Adapters** - Plugin architecture supporting multiple platforms

## Development Commands

### Build & Development
```bash
# Build all TypeScript to JavaScript
npm run build

# Build only the main source
npm run build

# Build browser extension
npm run build:extension

# Development mode (run TypeScript directly without building)
npm run dev:submit          # Run main automation script
npm run dev:monitor         # Run API monitor
npm run dev:profiles        # Run profile CLI
```

### Running the System
```bash
# Submit content via automation
npm run submit

# Monitor API endpoints
npm run monitor

# Profile management
npm run profiles            # Interactive profile CLI
npm run profiles:sync       # Sync profiles with cloud
npm run profiles:stats      # Show profile statistics

# Campaign management
npm run platform:submit     # Single platform submission
npm run platform:campaign   # Create and launch campaign
npm run platform:campaigns  # List campaigns
npm run platform:queue      # View submission queue
```

### API Service
```bash
# Start the API server (port 4000 by default)
node dist/api/server.js

# Or use the start script (if defined)
npm run start:api
```

### Database
```bash
# Push Supabase migrations
npm run supabase:migrate
```

### Cleanup
```bash
npm run clean    # Remove dist, browser-profiles, and metadata
```

## Architecture

### Core Components

**Platform Adapter Pattern** (`src/adapters/`)
- Each platform extends `BasePlatformAdapter` (abstract class)
- Adapters implement: `authenticate()`, `validateSession()`, `submit()`, `validateContent()`, `transformContent()`
- Current adapters: `hot100ai-adapter.ts`, `producthunt-adapter.ts`, `twitter-adapter.ts`, `linkedin-adapter.ts`
- Add new platforms by creating a new adapter extending the base class

**Submission Orchestrator** (`src/services/submission-orchestrator.ts`)
- Manages queue of submission jobs
- Handles concurrency limits, retry logic, rate limiting
- Emits events: `job:added`, `job:processing`, `job:completed`, `job:failed`, `job:retry`
- Registered platforms are used to execute submissions

**Profile Management** (`src/services/session-profile-manager.ts`)
- Uses Playwright persistent browser contexts to store login sessions
- No passwords stored - users manually login via browser, session is persisted
- Supports: Google, X/Twitter, GitHub, Facebook, LinkedIn
- Profile rotation strategies: round-robin (default), random, least-used
- Profile health checking and session validation

**Campaign Manager** (`src/services/campaign-manager.ts`)
- Coordinates multi-platform submissions
- Supports scheduling types: immediate, scheduled, staggered
- Campaign lifecycle: draft → scheduled → running → completed/paused
- Platform-specific delays and priority handling

**Content Template Engine** (`src/services/content-template-engine.ts`)
- Adapts content for different platform requirements
- Handles character limits, media transformations
- Platform-specific content overrides

### API Service (`src/api/`)

**Server** (`server.ts`)
- Express app with Socket.IO for WebSocket support
- Initializes and shares: `profileManager`, `orchestrator`, `campaignManager`, `templateEngine`
- Middleware: Helmet (security), CORS, compression, rate limiting
- Authentication via API keys

**Routes**
- `profile.routes.ts` - Profile CRUD, sync, health checks
- `submission.routes.ts` - Create submissions, track status, retry
- `campaign.routes.ts` - Campaign CRUD, launch, pause/resume
- `apikey.routes.ts` - API key management

**Services**
- `database.service.ts` - Supabase integration
- `queue.service.ts` - Bull queue for job processing (Redis-backed)

### Type System

**Platform Types** (`src/types/platform.types.ts`)
- `PlatformAdapter` - Interface all adapters must implement
- `Content` - Standardized content structure with platform overrides
- `SubmissionResult` - Result of submission attempts
- `Profile` - User profile with session data
- `ValidationResult` - Content validation errors and warnings

**Profile Types** (`src/types/profile-session.types.ts`)
- `BrowserProfile` - Profile with browser data directory
- `SessionMetadata` - Session health info (cookies, localStorage, domains)
- `ProfileSettings` - Viewport, proxy, locale, timezone settings

### Browser Extension

Located in `browser-extension/`:
- Chrome extension for assisted form filling
- Captures API requests from target websites
- Helps with manual login flows

### SDK

Located in `sdk/`:
- TypeScript/JavaScript SDK for API consumption
- Supports: profiles, campaigns, submissions, webhooks, analytics
- WebSocket integration for real-time updates
- Full type definitions exported

## Key Patterns

### Adding a New Platform

1. Create adapter in `src/adapters/newplatform-adapter.ts`
2. Extend `BasePlatformAdapter`
3. Implement required methods:
   - `platformId`, `platformName`, `platformType`, `capabilities`
   - `submit()` - main submission logic
   - `getRequiredFields()` - form fields required
4. Register in `src/api/server.ts`:
   ```typescript
   orchestrator.registerPlatform(new NewPlatformAdapter());
   ```

### Content Structure

Content supports platform-specific overrides:
```typescript
{
  title: "Base title",
  description: "Base description",
  platformOverrides: {
    twitter: {
      title: "Twitter-specific title",
      description: "Shorter for Twitter",
      customFields: { hashtags: "#tech" }
    },
    linkedin: {
      title: "Professional title for LinkedIn"
    }
  }
}
```

### Profile Session Flow

1. Create profile: `profileManager.createProfile(name, platform)`
2. Setup login: `profileManager.setupProfileLogin(profileId)` - opens browser for manual login
3. Session saved to: `browser-profiles/{profileId}/`
4. Use profile: adapters automatically load saved session
5. Check health: `profileManager.checkProfileHealth(profileId)`

### Campaign Execution

1. Create campaign: `campaignManager.createCampaign(name, content, platforms, schedule)`
2. Launch: `campaignManager.launchCampaign(campaignId)`
3. Creates jobs in orchestrator queue
4. Orchestrator processes jobs based on schedule/priority
5. WebSocket events emitted for real-time tracking

## Environment Configuration

Key environment variables (see `.env.example`):
- `SUPABASE_URL`, `SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_KEY` - Database
- `PORT` - API server port (default: 4000)
- `BROWSER_HEADLESS` - Run browser in headless mode (default: true)
- `MAX_CONCURRENT` - Max concurrent submissions (default: 3)
- `ROTATION_TYPE` - Profile rotation: round-robin, random, least-used
- `CORS_ORIGINS` - Allowed CORS origins
- `JWT_SECRET`, `ENCRYPTION_KEY` - Security

## Database

**Supabase** is used for:
- User authentication (via Supabase Auth)
- Profile storage and sharing
- Campaign persistence
- Submission history and analytics
- Organization management

Migrations in `supabase/migrations/`:
- `001_create_tables.sql` - Core tables
- `002_api_tables.sql` - API-specific tables

## Testing

Currently no automated tests. When adding:
- Unit tests for adapter logic
- Integration tests for API endpoints
- E2E tests with Playwright for browser automation

## Important Notes

- **Session Storage**: Browser profiles stored in `browser-profiles/` directory, don't delete this
- **Rate Limiting**: Each platform has different rate limits, respect them to avoid bans
- **Concurrent Jobs**: Default is 3 concurrent submissions, configurable via `MAX_CONCURRENT`
- **Manual Login**: First-time profile setup requires manual login in browser window
- **Profile Rotation**: System automatically rotates profiles to distribute load
- **Platform Changes**: Adapters may break if target platforms change their UI/API

## File Organization

```
src/
├── adapters/           # Platform adapter implementations
├── api/                # API server (Express, Socket.IO)
│   ├── middleware/     # Auth, error handling, rate limiting
│   ├── routes/         # REST endpoints
│   └── services/       # Database, queue services
├── cli/                # Command-line tools
├── services/           # Core business logic
│   ├── submission-orchestrator.ts
│   ├── session-profile-manager.ts
│   ├── campaign-manager.ts
│   └── content-template-engine.ts
└── types/              # TypeScript definitions

sdk/                    # Automation SDK (published separately)
browser-extension/      # Chrome extension
supabase/              # Database migrations
```
