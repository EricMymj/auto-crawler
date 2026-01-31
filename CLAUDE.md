# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Brief

**Hot100.ai Auto-Crawler** is a multi-platform automation system (v5.0.0) for:
- **Content Submission**: Automated submission to Product Hunt, Hot100.ai, Twitter/X, LinkedIn, Facebook
- **Web Scraping**: Browser extension-based scraping of TikTok profiles, Product Hunt listings, Hot100.ai products
- **Profile Management**: Cloud-synced browser session profiles with Supabase backend
- **Campaign Management**: Multi-platform campaign orchestration with scheduling

**Tech Stack**: TypeScript, Node.js, Express, Playwright, Chrome Extension (Manifest V3), Supabase, Bull Queue

---

## Project Overview

This is a **multi-platform automation system** for submitting content, products, and campaigns across various platforms (Product Hunt, Hot100.ai, Twitter/X, LinkedIn, Facebook). The system consists of:

1. **CLI Tools** - Node.js/TypeScript command-line interfaces for profile management and submissions
2. **API Service** - Express-based REST API with WebSocket support for real-time updates
3. **Automation SDK** - TypeScript/JavaScript SDK for programmatic access
4. **Browser Extension** - Chrome Manifest V3 extension for web scraping
5. **Platform Adapters** - Plugin architecture supporting multiple platforms

## Development Commands

### Build & Development
```bash
# Build main TypeScript code
npm run build

# Build browser extension (uses esbuild for bundling)
cd browser-extension && npm run build

# Build extension with TypeScript only (no bundling)
cd browser-extension && npm run build:tsc

# Development mode (run TypeScript directly without building)
npm run dev:submit          # Run main automation script
npm run dev:monitor         # Run API monitor
npm run dev:profiles        # Run profile CLI

# Clean all build artifacts
npm run clean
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
- **Chrome Manifest V3 Extension** for web scraping
- Polls API for scraping tasks (30s interval, configurable)
- Dynamically injects platform-specific content scripts
- Local task queue with retry logic and exponential backoff

**Build System**: Uses **esbuild** for proper bundling:
- Background script → ES Module format (Manifest V3 requirement)
- Popup script → IIFE format
- Content scripts → IIFE format (no ES exports - uses global registration)
- Library files → IIFE format

**Key Files**:
- `src/background.ts` - Service worker with task polling and script injection
- `src/popup-config.ts` - Configuration popup UI
- `src/lib/api-client.ts` - API communication layer
- `src/lib/task-queue.ts` - Local task queue management
- `src/content/{platform}/scrape.ts` - Platform scrapers (auto-register globally)

**Important Implementation Details**:

1. **Content Scripts**: Must NOT use `export` statements. They register themselves globally on `window.__{platformId}_scraper__`.

2. **Service Worker Compatibility**:
   - Use `setTimeout()` directly, NOT `window.setTimeout()` (service workers don't have `window`)
   - Proper initialization guards to prevent duplicate initialization
   - Service worker lifecycle handlers (`onSuspend`, `onSuspendCanceled`)

3. **Task Lifecycle**:
   - Before executing tasks, extension calls `apiClient.startTask(taskId)` to notify API server
   - This changes task status from "pending" to "processing" on the server
   - Then executes scraping and submits result via `apiClient.submitResult()`

4. **Tab Management**:
   - Uses `task.target.url` for navigation (not base platform URL)
   - Looks for exact URL match first to reuse tabs
   - Navigates existing platform tabs to new target URLs
   - Platform-specific timeouts: TikTok (30s), Product Hunt (15s), Hot100.ai (10s), Default (20s)

5. **Configuration**:
   - API URL and key stored in `chrome.storage.local`
   - Configurable polling interval (10-300 seconds)
   - Extension popup for configuration and status monitoring

### SDK

Located in `sdk/`:
- TypeScript/JavaScript SDK for API consumption
- Supports: profiles, campaigns, submissions, webhooks, analytics
- WebSocket integration for real-time updates
- Full type definitions exported

## Scraping System (New)

### Architecture Overview

The scraping system consists of three main components:

**1. Backend API Service** (`src/api/`)
- Task creation and management
- Platform adapter registry with auto-discovery
- In-memory task queue with retry logic
- 13 REST endpoints for scraping operations

**2. Browser Extension** (`browser-extension/`)
- Manifest V3 service worker
- Polling-based task fetching (30s intervals)
- Dynamic platform script injection
- Local task queue management

**3. Platform Scrapers** (`browser-extension/src/content/`)
- Platform-specific scraping scripts
- Standard scraper interface
- Auto-registration system
- Helper utilities for data extraction

### Core Components

**Adapter Registry** (`src/services/adapter-registry.ts`)
- Auto-discovers platform adapters from `/src/adapters/*-adapter.ts`
- Validates platform capabilities (scrape-list, scrape-detail, scrape-metrics)
- Maps URLs to appropriate adapters
- Helper: `adapterRegistry.getPlatformInfo()`, `canPerformAction()`

**Scraping Queue** (`src/services/scraping-queue.ts`)
- In-memory queue with task lifecycle management
- Priority-based sorting
- Automatic retry with exponential backoff
- Methods: `createTask()`, `poll()`, `start()`, `complete()`, `fail()`

**Scraping API Routes** (`src/api/routes/scraping.routes.ts`)
- `POST /api/v1/scraping/tasks` - Create task
- `GET /api/v1/scraping/tasks/pending` - Poll for tasks (extension uses this)
- `POST /api/v1/scraping/tasks/:id/start` - Mark task as processing
- `POST /api/v1/scraping/tasks/:id/result` - Submit scraping result
- `GET /api/v1/scraping/tasks/:id` - Get task status
- `GET /api/v1/scraping/platforms` - List available platforms
- `GET /api/v1/scraping/stats` - Queue statistics
- `DELETE /api/v1/scraping/tasks/:id` - Cancel task
- `POST /api/v1/scraping/tasks/:id/fail` - Report task failure
- `GET /api/v1/scraping/results` - List all results
- `GET /api/v1/scraping/results/:taskId` - Get specific result
- `DELETE /api/v1/scraping/results` - Clear old results

**Browser Extension Background Service** (`browser-extension/src/background.ts`)
- Polls API for pending tasks
- Injects platform-specific scraping scripts
- Manages local task queue
- Handles task lifecycle (pending → processing → completed/failed)

**Platform Registry** (`browser-extension/src/lib/platform-registry.ts`)
- Auto-registers platform scrapers
- URL pattern matching
- Platform discovery by hostname

### Type System

**Scraping Types** (`src/types/scraping.types.ts`)

```typescript
interface ScrapingTask {
  id: string;
  platformId: string;
  action: 'scrape-list' | 'scrape-detail' | 'scrape-metrics';
  target: { url?: string; query?: string; filters?: Record<string, any> };
  context: { priority: number; timeout: number; retryCount: number; maxRetries?: number };
  status: 'pending' | 'processing' | 'completed' | 'failed';
  createdAt: string;
  scheduledAt?: string;
}

interface ScrapingResult {
  taskId: string;
  platformId: string;
  success: boolean;
  data: {
    items?: ScrapedItem[];
    detail?: ScrapedItem;
    metrics?: any[];
    pageInfo?: { currentPage: number; totalPages: number; hasNextPage: boolean };
  };
  errors?: Array<{ code: string; message: string }>;
  timestamp: string;
  executionTime: number;
}

interface PlatformScript {
  platformId: string;
  platformName: string;
  urlPatterns: string[];
  scrape: (task: ScrapingTask) => Promise<ScrapingResult>;
}
```

### Scraping Flow

```
1. User/Client creates task via API
   POST /api/v1/scraping/tasks
   ↓
2. Task stored in queue with status "pending"
   ↓
3. Extension polls: GET /api/v1/scraping/tasks/pending (every 30s)
   ↓
4. API returns pending tasks for extension
   ↓
5. Extension picks task, calls POST /api/v1/scraping/tasks/:id/start
   ↓
6. Extension injects platform-specific content script
   ↓
7. Content script executes scraping on page
   ↓
8. Result returned to background script
   ↓
9. Background posts: POST /api/v1/scraping/tasks/:id/result
   ↓
10. API marks task as "completed" and stores result
```

### Adding a New Platform Scraper

1. **Create platform script** in `browser-extension/src/content/{platform}/scrape.ts`:

```typescript
import { ScrapingTask } from '../../lib/api-client';
import { ScrapingResult, PlatformScript } from '../../lib/platform-registry';

async function scrapeMyPlatform(task: ScrapingTask): Promise<ScrapingResult> {
  const items = [];

  // Your scraping logic
  const elements = document.querySelectorAll('.item-selector');
  for (const el of elements) {
    items.push({
      id: `platform-${Date.now()}`,
      title: el.querySelector('.title')?.textContent,
      description: el.querySelector('.desc')?.textContent,
      url: el.querySelector('a')?.href,
      thumbnail: el.querySelector('img')?.src,
      metadata: { platform: 'platform', scrapedAt: new Date().toISOString() }
    });
  }

  return {
    items,
    pageInfo: { currentPage: 1, totalPages: 1, hasNextPage: false }
  };
}

// Platform registration (NO export - uses global registration)
const myPlatformPlatform: PlatformScript = {
  platformId: 'myplatform',
  platformName: 'My Platform',
  urlPatterns: ['*://*.myplatform.com/*'],
  scrape: scrapeMyPlatform,
};

// Auto-register on load
if (typeof window !== 'undefined') {
  (window as any).__myplatform_scraper__ = myPlatformPlatform;
  console.log('✅ My Platform scraper loaded');
}
```

2. **Update `browser-extension/build-bundle.js`** to include the new script:

```javascript
const contentScripts = [
  'src/content/hot100ai/scrape.ts',
  'src/content/producthunt/scrape.ts',
  'src/content/tiktok/scrape.ts',
  'src/content/myplatform/scrape.ts', // Add this line
];
```

3. **Update `browser-extension/manifest.json`**:
   - Add host permission for the platform
   - Add web accessible resource for the scraper

4. **Build extension**:

```bash
cd browser-extension && npm run build
```

### Testing

Run integration tests:

```bash
node test-integration.js
```

This tests:
- Platform discovery (4 platforms auto-discovered)
- Task creation
- Task polling
- Task start
- Result submission
- Task status retrieval
- Queue statistics

### Quick Start

See documentation:
- [QUICK_START.md](./QUICK_START.md) - Main project quick start
- [SCRAPING_QUICK_START.md](./SCRAPING_QUICK_START.md) - Scraping-specific guide
- [browser-extension/README.md](./browser-extension/README.md) - Extension documentation

### Supported Scraping Platforms

| Platform | Platform ID | Scraper Location | Status |
|----------|-------------|------------------|--------|
| TikTok | `tiktok` | `content/tiktok/scrape.ts` | ✅ Active |
| Product Hunt | `producthunt` | `content/producthunt/scrape.ts` | ✅ Active |
| Hot100.ai | `hot100ai` | `content/hot100ai/scrape.ts` | ✅ Active |

---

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

**Browser Extension Testing**:
- `test-extension-build.js` - Automated build verification (15 tests)
  - Verifies file existence, manifest validity, content script patterns
- `EXTENSION_TEST_GUIDE.md` - Comprehensive manual testing guide
  - Service worker testing, popup testing, content script testing

Run extension build tests:
```bash
cd browser-extension && node test-extension-build.js
```

**Main Project Testing**:
- `test-integration.js` - API integration tests
  - Platform discovery, task creation, polling, result submission

Run integration tests:
```bash
node test-integration.js
```

**Future Tests**:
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

## Browser Extension - Common Issues & Fixes

### Issue: "window is not defined" in Service Worker
**Cause**: Using `window.setTimeout()` instead of global `setTimeout()`
**Fix**: Service workers don't have access to `window` object. Use `setTimeout()` directly without the `window.` prefix.

### Issue: "Task is not in processing state"
**Cause**: Extension marks task as processing locally but doesn't notify API server
**Fix**: Call `await apiClient.startTask(taskId)` before executing the task. This tells the API to change status from "pending" to "processing".

### Issue: Extension keeps loading same page (e.g., @zachking) for different tasks
**Cause**: Tab finding logic uses base platform URL instead of actual target URL from task
**Fix**: Use `task.target.url` for navigation. When reusing tabs, navigate them to the new target URL.

### Issue: Tab timeout errors
**Cause**: Default timeout too short for slow-loading platforms
**Fix**: Platform-specific timeouts:
- TikTok: 30 seconds (lazy loading)
- Product Hunt: 15 seconds (lots of content)
- Hot100.ai: 10 seconds (fast)
- Default: 20 seconds

### Issue: Extension won't load (inactive in chrome://extensions/)
**Cause**: Missing icon files referenced in manifest.json
**Fix**: Create icon files (16x16, 48x48, 128x128) or remove icon references from manifest

### Issue: Content script not loading
**Cause**: Using `export` statements in content scripts
**Fix**: Content scripts must use IIFE format and register globally:
```typescript
// Wrong:
export const platform = { ... };

// Correct:
const platform = { ... };
if (typeof window !== 'undefined') {
  (window as any).__platform_scraper__ = platform;
}
```

### Debugging Extension Service Worker
1. Go to `chrome://extensions/`
2. Find your extension and click "Service worker" link
3. Check console for errors
4. Use `console.log()` extensively for debugging

### Debugging Content Scripts
1. Open the target webpage (e.g., tiktok.com/@username)
2. Open DevTools (F12)
3. Check Console tab for content script logs
4. Verify scraper loaded: `window.__tiktok_scraper__` should be defined

## File Organization

```
project-root/
├── src/
│   ├── adapters/           # Platform adapter implementations
│   ├── api/                # API server (Express, Socket.IO)
│   │   ├── middleware/     # Auth, error handling, rate limiting
│   │   ├── routes/         # REST endpoints (scraping, profiles, campaigns)
│   │   └── services/       # Database, queue services
│   ├── cli/                # Command-line tools
│   ├── services/           # Core business logic
│   │   ├── submission-orchestrator.ts
│   │   ├── session-profile-manager.ts
│   │   ├── campaign-manager.ts
│   │   ├── scraping-queue.ts
│   │   └── adapter-registry.ts
│   └── types/              # TypeScript definitions
│
├── browser-extension/      # Chrome Manifest V3 Extension
│   ├── src/
│   │   ├── background.ts          # Service worker
│   │   ├── popup-config.ts        # Popup UI logic
│   │   ├── lib/                   # API client, task queue
│   │   └── content/
│   │       ├── hot100ai/scrape.ts
│   │       ├── producthunt/scrape.ts
│   │       └── tiktok/scrape.ts
│   ├── dist/               # Built output (generated)
│   ├── icons/              # Extension icons (16, 48, 128)
│   ├── manifest.json
│   ├── build-bundle.js     # esbuild configuration
│   ├── package.json
│   ├── test-extension-build.js    # Build verification tests
│   └── EXTENSION_TEST_GUIDE.md    # Manual testing guide
│
├── sdk/                    # Automation SDK (published separately)
├── supabase/              # Database migrations
├── admin.html             # Admin dashboard UI
├── test-integration.js    # API integration tests
├── CLAUDE.md              # This file (AI assistant context)
├── README.md              # Project README
├── QUICK_START.md         # Quick start guide
└── SCRAPING_QUICK_START.md # Scraping-specific guide
```
