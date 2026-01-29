# Task Plan: Platform Adapter & Browser Extension Iteration

## Project Overview

**Goal**: Design and implement an extensible, simplified multi-site crawler system using platform adapter pattern with Chrome extension integration.

**Timeline**: Q1 2025

**Status**: 📋 Planning Phase

---

## Phase 1: Architecture Design ✅ (Complete)

### Objectives
- [x] Define extensible adapter registration mechanism
- [x] Design task distribution protocol (API ↔ Extension)
- [x] Standardize data structures for cross-platform compatibility
- [x] Plan Chrome Extension Manifest V3 compliance

### Final Decisions
1. **✅ Adapter Registration**: Auto-discovery from `/adapters` directory
2. **✅ Task Queue**: Polling-based (30s interval)
3. **✅ Data Schema**: Core fields + platform-specific extensions
4. **✅ Auth Storage**: Extension handles login (chrome.storage.local)
5. **✅ Scope**: Scraping-focused (submission deferred)
6. **✅ Simplification**: No cloud sync, local-only MVP

---

## Phase 2: Core Scraping Infrastructure 🚀 (Starting Feb 3)

### 2.1 Adapter Registry (Auto-Discovery)

**File**: `src/services/adapter-registry.ts`

```typescript
class AdapterRegistry {
  private adapters: Map<string, PlatformAdapter> = new Map()

  // Auto-discover and register all adapters
  async autoDiscover(): Promise<void> {
    const adapterFiles = glob('./src/adapters/*-adapter.ts')
    for (const file of adapterFiles) {
      const AdapterClass = await import(file)
      const adapter = new AdapterClass.default()
      this.register(adapter)
    }
  }

  register(adapter: PlatformAdapter): void {
    this.adapters.set(adapter.platformId, adapter)
    console.log(`✅ Registered: ${adapter.platformName}`)
  }

  get(platformId: string): PlatformAdapter | undefined {
    return this.adapters.get(platformId)
  }

  list(): PlatformAdapter[] {
    return Array.from(this.adapters.values())
  }

  getScrapingCapabilities(): Map<string, ScrapingCapabilities> {
    // Return only scraping-related capabilities
  }
}
```

### 2.2 Scraping Task Protocol

**Simplified Task Structure** (Scraping-focused):
```typescript
interface ScrapingTask {
  id: string
  platformId: string
  action: 'scrape-list' | 'scrape-detail' | 'scrape-metrics'
  target: {
    url?: string           // Specific URL to scrape
    query?: string         // Search query
    filters?: Record<string, any>
  }
  context: {
    priority: number
    timeout: number
    retryCount: number
  }
  createdAt: Date
  status: 'pending' | 'processing' | 'completed' | 'failed'
}
```

**Scraping Result Structure**:
```typescript
interface ScrapingResult {
  taskId: string
  platformId: string
  success: boolean
  data: {
    items?: ScrapedItem[]      // List of scraped items
    detail?: ScrapedItem       // Single item detail
    metrics?: ScrapedMetrics   // Platform metrics
    pageInfo?: {
      currentPage: number
      totalPages: number
      hasNextPage: boolean
    }
  }
  errors?: Error[]
  timestamp: Date
  executionTime: number
}

interface ScrapedItem {
  id: string
  title: string
  description: string
  url: string
  thumbnail?: string
  metadata: Record<string, any>  // Platform-specific fields
  scrapedAt: Date
}
```

### 2.3 Task Queue (In-Memory for MVP)

**File**: `src/services/scraping-queue.ts`

```typescript
class ScrapingQueue {
  private pending: ScrapingTask[] = []
  private processing: Set<string> = new Set()
  private completed: Map<string, ScrapingResult> = new Map()

  async enqueue(task: ScrapingTask): Promise<void> {
    this.pending.push(task)
    this.sortByPriority()
  }

  async poll(limit: number = 10): Promise<ScrapingTask[]> {
    return this.pending.slice(0, limit)
  }

  async startProcessing(taskId: string): Promise<void> {
    const index = this.pending.findIndex(t => t.id === taskId)
    if (index !== -1) {
      const task = this.pending.splice(index, 1)[0]
      task.status = 'processing'
      this.processing.add(taskId)
    }
  }

  async complete(taskId: string, result: ScrapingResult): Promise<void> {
    this.processing.delete(taskId)
    this.completed.set(taskId, result)
  }
}
```

---

## Phase 3: Scraping API Implementation 🛠️

### 3.1 Task Management Endpoints

**File**: `src/api/routes/scraping.routes.ts`

```
POST   /api/v1/scraping/tasks           # Create scraping task
GET    /api/v1/scraping/tasks           # List all tasks
GET    /api/v1/scraping/tasks/:id       # Get task status
POST   /api/v1/scraping/tasks/:id/cancel # Cancel task
GET    /api/v1/scraping/tasks/pending   # Get pending tasks (for extension polling)
POST   /api/v1/scraping/tasks/:id/result# Submit scraping result (from extension)
GET    /api/v1/scraping/results         # Get scraping results
```

### 3.2 Platform Discovery Endpoint

```
GET    /api/v1/scraping/platforms       # List available scraping platforms
GET    /api/v1/scraping/platforms/:id   # Get platform capabilities
```

**Response**:
```json
{
  "platforms": [
    {
      "id": "hot100ai",
      "name": "Hot100.ai",
      "capabilities": {
        "scrapeList": true,
        "scrapeDetail": true,
        "scrapeMetrics": true,
        "maxItemsPerPage": 20
      }
    }
  ]
}
```

### 3.3 Simple Authentication (API Key)

**Middleware**: `src/api/middleware/api-key-auth.ts`

```typescript
export async function validateApiKey(req, res, next) {
  const apiKey = req.headers['x-api-key']
  if (!apiKey) {
    return res.status(401).json({ error: 'API key required' })
  }

  // For MVP: simple validation (in production, check database)
  if (apiKey.startsWith('sk-') && apiKey.length >= 20) {
    req.apiKey = apiKey
    next()
  } else {
    res.status(401).json({ error: 'Invalid API key' })
  }
}
```

**Usage**:
1. User generates API key via CLI: `npm run generate-api-key`
2. API key stored in extension: `chrome.storage.local.set({ apiKey })`
3. Extension sends key with each request

---

## Phase 4: Chrome Extension Implementation

### 4.1 Architecture Components

```
browser-extension/
├── manifest.json          # Manifest V3
├── background.ts          # Service worker (task coordinator)
├── content/
│   ├── base-script.ts     # Base content script interface
│   └── [platform]/
│       └── [platform]-script.ts  # Platform-specific logic
├── lib/
│   ├── task-queue.ts      # Local task queue management
│   ├── api-client.ts      # API communication
│   └── platform-registry.ts # Platform detector & script loader
└── popup/
    └── popup.ts           # UI for status & manual triggers
```

### 4.2 Task Processing Flow

**background.ts** (Service Worker):
```typescript
class TaskProcessor {
  async pollTasks(): Promise<void> {
    const tasks = await apiClient.getPendingTasks()
    for (const task of tasks) {
      await this.executeTask(task)
    }
  }

  async executeTask(task: ExtensionTask): Promise<CrawlResult> {
    // 1. Load platform-specific content script
    const script = await platformRegistry.getScript(task.platformId)

    // 2. Inject script into active tab
    const tab = await this.getPlatformTab(task.platformId)
    const result = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: script.handler,
      args: [task.payload]
    })

    // 3. Send result back to API
    await apiClient.submitResult(task.id, result)

    return result
  }
}
```

### 4.3 Platform Script Registration

**Mechanism**: Convention-over-Configuration

```typescript
// Each platform script exports standard interface
// content/hot100ai/hot100ai-script.ts
export default {
  platformId: 'hot100ai',
  urlPatterns: ['*://*.hot100.ai/*'],

  async detect(page: Document): Promise<boolean> {
    return page.location.hostname.includes('hot100.ai')
  },

  async scrape(payload: ScrapingPayload): Promise<CrawlResult> {
    // Platform-specific scraping logic
  },

  async submit(payload: SubmissionPayload): Promise<CrawlResult> {
    // Platform-specific submission logic
  }
}
```

**Auto-Discovery**:
```typescript
// Platform Registry scans content/ directory
class PlatformRegistry {
  async loadAll(): Promise<void> {
    const modules = import.meta.glob('./content/*/*-script.ts')
    for (const path in modules) {
      const module = await modules[path]()
      this.register(module.default)
    }
  }
}
```

### 4.4 Manifest V3 Compliance

**manifest.json**:
```json
{
  "manifest_version": 3,
  "name": "Multi-Platform Crawler",
  "version": "2.0.0",
  "permissions": [
    "storage",
    "activeTab",
    "scripting",
    "tabs"
  ],
  "host_permissions": [
    "http://localhost:4000/*",
    "https://api.production.com/*"
  ],
  "background": {
    "service_worker": "background.js",
    "type": "module"
  },
  "action": {
    "default_popup": "popup/popup.html"
  }
}
```

---

## Phase 5: Adding New Platforms (Simplified Workflow)

### Step-by-Step Process

**1. Create Adapter** (Backend)
```bash
# File: src/adapters/newsite-adapter.ts
export class NewSiteAdapter extends BasePlatformAdapter {
  platformId = 'newsite'
  platformName = 'New Site'
  // ... implement required methods
}
```

**2. Register Adapter**
```typescript
// src/api/server.ts
import { NewSiteAdapter } from '../adapters/newsite-adapter'
orchestrator.registerPlatform(new NewSiteAdapter())
```

**3. Create Content Script** (Extension)
```bash
# File: browser-extension/content/newsite/newsite-script.ts
export default {
  platformId: 'newsite',
  urlPatterns: ['*://*.newsite.com/*'],
  async scrape(payload) { /* ... */ },
  async submit(payload) { /* ... */ }
}
```

**4. Test Integration**
```bash
# Start API server
npm run build && node dist/api/server.js

# Load extension in Chrome
# Navigate to newsite.com
# Test via popup or API endpoint
```

**Total Steps**: 4 files, ~100 lines of code

---

## Phase 6: Testing & Validation

### Integration Tests
- [ ] Adapter registration/discovery
- [ ] Task creation and distribution
- [ ] Extension task execution
- [ ] Result reporting
- [ ] Error handling and retry

### E2E Test Scenarios
1. **Basic Flow**: Create task → Extension executes → Result returned
2. **Multi-Platform**: Simultaneous tasks for different platforms
3. **Error Recovery**: Failed task → Retry → Success
4. **New Platform**: Add adapter → Verify integration

---

## Deliverables

### Code Files
- [ ] `src/services/adapter-registry.ts`
- [ ] `src/types/crawler.types.ts`
- [ ] `src/api/routes/task.routes.ts`
- [ ] `src/api/services/extension-gateway.ts`
- [ ] `browser-extension/background.ts` (refactored)
- [ ] `browser-extension/lib/task-queue.ts`
- [ ] `browser-extension/lib/api-client.ts`
- [ ] `browser-extension/lib/platform-registry.ts`
- [ ] Example platform script

### Documentation
- [ ] Adapter development guide
- [ ] Extension integration guide
- [ ] API specification
- [ ] Deployment instructions

---

## Open Questions

1. **Task Polling Frequency**: How often should extension poll? (Recommend: 30s idle, 5s active)
2. **Offline Support**: Should extension queue tasks when offline? (Recommend: No, keep simple)
3. **Multiple Tabs**: Handle if user opens multiple tabs of same platform? (Recommend: First tab wins)
4. **Session Persistence**: Where to store auth tokens? (Recommend: chrome.storage.local, encrypted)

---

## Progress Tracking

- **Phase 1**: 📋 Planning (0%)
- **Phase 2**: 📋 Infrastructure Design (0%)
- **Phase 3**: 📋 API Implementation (0%)
- **Phase 4**: 📋 Extension Implementation (0%)
- **Phase 5**: 📋 Documentation (0%)
- **Phase 6**: 📋 Testing (0%)

**Overall Progress**: 0% complete
