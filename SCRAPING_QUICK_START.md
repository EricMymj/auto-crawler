# Scraping System Quick Reference

**Week of Feb 3, 2025 - Implementation Week**

---

## 🎯 Goal

Build a simplified, extensible web scraping system where:
- **API** creates and queues scraping tasks
- **Chrome Extension** polls for tasks and executes them
- **Platform Scripts** auto-discovered and injected as needed

---

## 📁 New File Structure

```
src/
├── services/
│   ├── adapter-registry.ts        # NEW: Auto-discover platform adapters
│   └── scraping-queue.ts           # NEW: In-memory task queue
├── types/
│   └── scraping.types.ts           # NEW: Scraping-specific types
├── api/
│   ├── routes/
│   │   └── scraping.routes.ts      # NEW: Task CRUD endpoints
│   └── middleware/
│       └── api-key-auth.ts         # NEW: Simple API key validation
└── adapters/
    ├── base-platform-adapter.ts    # MODIFY: Add scraping support
    ├── hot100ai-adapter.ts         # MODIFY: Implement scraping methods
    └── producthunt-adapter.ts      # MODIFY: Implement scraping methods

browser-extension/
├── manifest.json                   # MODIFY: Manifest V3
├── background.ts                   # NEW: Service worker
├── lib/
│   ├── api-client.ts               # NEW: Backend communication
│   ├── task-queue.ts               # NEW: Local task management
│   └── platform-registry.ts        # NEW: Script auto-discovery
└── content/
    ├── base/
    │   └── scraping-interface.ts   # NEW: Base scraper interface
    ├── hot100ai/
    │   └── scrape.ts               # NEW: Hot100.ai scraper
    └── producthunt/
        └── scrape.ts               # NEW: ProductHunt scraper
```

---

## 🔑 Key Types

### ScrapingTask
```typescript
interface ScrapingTask {
  id: string                  // UUID
  platformId: string          // 'hot100ai', 'producthunt', etc.
  action: 'scrape-list' | 'scrape-detail' | 'scrape-metrics'
  target: {
    url?: string              // Specific URL (optional)
    query?: string            // Search query (optional)
    filters?: Record<string, any>
  }
  context: {
    priority: number          // 1-10, default 5
    timeout: number           // ms, default 30000
    retryCount: number        // current retry attempt
  }
  createdAt: Date
  status: 'pending' | 'processing' | 'completed' | 'failed'
}
```

### ScrapingResult
```typescript
interface ScrapingResult {
  taskId: string
  platformId: string
  success: boolean
  data: {
    items?: ScrapedItem[]     // For scrape-list
    detail?: ScrapedItem      // For scrape-detail
    metrics?: ScrapedMetrics  // For scrape-metrics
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

---

## 🔄 Task Flow

```
1. User/CLI → POST /api/v1/scraping/tasks
   ↓
2. API → ScrapingQueue.enqueue(task)
   ↓
3. Extension → GET /api/v1/scraping/tasks/pending (every 30s)
   ↓
4. API → Returns pending tasks for supported platforms
   ↓
5. Extension → For each task:
   a. Load platform script via PlatformRegistry
   b. Inject script into tab
   c. Execute scraping function
   d. Collect result
   ↓
6. Extension → POST /api/v1/scraping/tasks/:id/result
   ↓
7. API → ScrapingQueue.complete(taskId, result)
   ↓
8. User → GET /api/v1/scraping/results
```

---

## 📝 Implementation Checklist

### Day 1: Backend Foundation

**`src/types/scraping.types.ts`**
```typescript
export interface ScrapingTask { /* see above */ }
export interface ScrapingResult { /* see above */ }
export interface ScrapedItem { /* see above */ }
export interface ScrapingCapabilities {
  scrapeList: boolean
  scrapeDetail: boolean
  scrapeMetrics: boolean
  maxItemsPerPage: number
}
```

**`src/services/adapter-registry.ts`**
```typescript
class AdapterRegistry {
  private adapters: Map<string, PlatformAdapter> = new Map()

  async autoDiscover(): Promise<void> {
    // Use import.meta.glob or glob package
  }

  register(adapter: PlatformAdapter): void { /* ... */ }
  get(platformId: string): PlatformAdapter | undefined { /* ... */ }
  list(): PlatformAdapter[] { /* ... */ }
  getScrapingCapabilities(platformId: string): ScrapingCapabilities { /* ... */ }
}

export const registry = new AdapterRegistry()
```

**`src/services/scraping-queue.ts`**
```typescript
class ScrapingQueue {
  private pending: ScrapingTask[] = []
  private processing: Set<string> = new Set()
  private completed: Map<string, ScrapingResult> = new Map()

  async enqueue(task: ScrapingTask): Promise<void> { /* ... */ }
  async poll(platformId?: string, limit: number = 10): Promise<ScrapingTask[]> { /* ... */ }
  async startProcessing(taskId: string): Promise<void> { /* ... */ }
  async complete(taskId: string, result: ScrapingResult): Promise<void> { /* ... */ }
  getResult(taskId: string): ScrapingResult | undefined { /* ... */ }
}

export const queue = new ScrapingQueue()
```

### Day 2: API Endpoints

**`src/api/middleware/api-key-auth.ts`**
```typescript
import { Request, Response, NextFunction } from 'express'

declare global {
  namespace Express {
    interface Request {
      apiKey?: string
    }
  }
}

export async function validateApiKey(req: Request, res: Response, next: NextFunction) {
  const apiKey = req.headers['x-api-key']
  if (!apiKey || !apiKey.startsWith('sk-') || apiKey.length < 20) {
    return res.status(401).json({ error: 'Invalid API key' })
  }
  req.apiKey = apiKey
  next()
}
```

**`src/api/routes/scraping.routes.ts`**
```typescript
import { Router } from 'express'
import { v4 as uuidv4 } from 'uuid'
import { queue } from '../../services/scraping-queue'
import { registry } from '../../services/adapter-registry'
import { validateApiKey } from '../middleware/api-key-auth'

const router = Router()

// Create scraping task
router.post('/tasks', validateApiKey, async (req, res) => {
  const task: ScrapingTask = {
    id: uuidv4(),
    platformId: req.body.platformId,
    action: req.body.action,
    target: req.body.target,
    context: req.body.context || { priority: 5, timeout: 30000, retryCount: 0 },
    createdAt: new Date(),
    status: 'pending'
  }
  await queue.enqueue(task)
  res.json(task)
})

// Get pending tasks (for extension polling)
router.get('/tasks/pending', validateApiKey, async (req, res) => {
  const tasks = await queue.poll(undefined, 10)
  res.json({ tasks })
})

// Submit scraping result
router.post('/tasks/:id/result', validateApiKey, async (req, res) => {
  const result: ScrapingResult = req.body
  await queue.complete(req.params.id, result)
  res.json({ success: true })
})

// Get scraping results
router.get('/results', validateApiKey, async (req, res) => {
  // Return completed results
  res.json({ results: [] })
})

// List platforms
router.get('/platforms', validateApiKey, async (req, res) => {
  const platforms = registry.list().map(a => ({
    id: a.platformId,
    name: a.platformName,
    capabilities: a.capabilities
  }))
  res.json({ platforms })
})

export default router
```

**`src/api/server.ts`** - Add:
```typescript
import scrapingRoutes from './routes/scraping.routes'
import { registry } from '../services/adapter-registry'

// Initialize
await registry.autoDiscover()

// Register routes
app.use('/api/v1/scraping', validateApiKey, scrapingRoutes)
```

### Day 3-4: Extension

See detailed implementation in `task_plan.md` Phase 4.

---

## 🧪 Testing

### Manual Test Flow

1. **Start API**:
```bash
npm run build
node dist/api/server.js
```

2. **Create Task**:
```bash
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-test-12345678901234567890" \
  -d '{
    "platformId": "hot100ai",
    "action": "scrape-list",
    "target": {
      "url": "https://hot100.ai"
    }
  }'
```

3. **Load Extension** in Chrome
4. **Navigate** to hot100.ai
5. **Wait** for extension to poll and execute
6. **Check Result**:
```bash
curl http://localhost:4000/api/v1/scraping/results \
  -H "X-API-Key: sk-test-12345678901234567890"
```

---

## 📚 Documentation Updates

After implementation, update:
- `CLAUDE.md` - Add scraping system architecture
- `README.md` - Add scraping usage examples
- `task_plan.md` - Mark Phase 2-4 as complete
- `progress.md` - Update implementation status

---

## ⚠️ Simplification Reminders

1. **NO cloud sync** - Local only
2. **NO submission** - Scraping only for now
3. **NO complex auth** - Simple API key
4. **NO WebSocket** - Polling is fine
5. **NO database** - In-memory queue for MVP
6. **NO complex profiles** - Extension handles login

---

## 🚀 Next Phase

After Week 1:
- Add more platform scrapers
- Implement pagination handling
- Add rate limiting
- Consider WebSocket for real-time updates
- Add database persistence

---

*Created: 2025-01-30*
*Implementation Start: 2025-02-03*
