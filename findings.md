# Research Findings: Platform Adapter & Browser Extension

## Current State Analysis

### Existing Architecture Review

**Strengths**:
- ✅ Clean `BasePlatformAdapter` abstraction
- ✅ Separation of concerns (adapters, orchestrator, profile manager)
- ✅ Type-safe TypeScript implementation
- ✅ Existing platform examples (Hot100.ai, ProductHunt, Twitter, LinkedIn)

**Gaps Identified**:
- ❌ No dynamic adapter registration mechanism
- ❌ No standardized task protocol for extension communication
- ❌ Extension lacks task queue management
- ❌ No platform script auto-discovery in extension
- ❌ Mixed responsibilities in current extension code

---

## Research: Chrome Extension Best Practices

### Manifest V3 Requirements

**Key Changes from V2**:
1. **Service Workers** replace background pages (no DOM access)
2. **Content Scripts** isolated from background (message passing required)
3. **Host Permissions** separated from regular permissions
4. **CSP Restrictions** stricter for remote code

**Best Practices**:
- ✅ Use `chrome.scripting.executeScript()` for dynamic injection
- ✅ Use `chrome.storage.local` for persistent data
- ✅ Use `chrome.alarms` for periodic tasks (better than setInterval)
- ✅ Implement proper error handling for all async operations
- ✅ Use `chrome.runtime.onMessage` for bidirectional communication

### Task Triggering Mechanisms

**Option 1: Polling** (Simple, Recommended for MVP)
```typescript
// Service worker sets up alarm
chrome.alarms.create('pollTasks', { periodInMinutes: 0.5 })

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name === 'pollTasks') {
    const tasks = await fetchPendingTasks()
    processTasks(tasks)
  }
})
```

**Pros**: Simple, reliable, works offline
**Cons**: Delay (polling interval), server load

**Option 2: WebSocket** (Real-time, More Complex)
```typescript
// Service worker maintains WebSocket connection
const ws = new WebSocket('wss://api.com/ws')

ws.onmessage = (event) => {
  const task = JSON.parse(event.data)
  processTask(task)
}
```

**Pros**: Instant, efficient
**Cons**: Connection management, battery drain, more complex

**Option 3: Push Notifications** (Chrome Native, Best UX)
```typescript
// Server sends push message via Chrome Push API
// Requires service worker and subscription setup
```

**Pros**: Native, efficient, works when extension closed
**Cons**: Complex setup, requires notification permissions

**Recommendation**: Start with polling (Option 1), add WebSocket (Option 2) later if needed

---

## Research: Adapter Registration Patterns

### Pattern 1: Explicit Registration (Current)

```typescript
// Manually register each adapter
orchestrator.registerPlatform(new Hot100AIAdapter())
orchestrator.registerPlatform(new ProductHuntAdapter())
```

**Pros**: Explicit, predictable, easy to debug
**Cons**: Boilerplate, must remember to add new adapters

### Pattern 2: Auto-Discovery (Recommended)

```typescript
// Automatically discover and register adapters
const adapters = await discoverAdapters('./adapters')
adapters.forEach(adapter => orchestrator.registerPlatform(adapter))
```

**Pros**: Zero config, automatic
**Cons**: Magic, harder to debug if issues

### Pattern 3: Registry with Metadata

```typescript
// Adapters self-register with metadata
@registerAdapter({
  id: 'hot100ai',
  name: 'Hot100.ai',
  type: 'product-launch',
  capabilities: { supportsMedia: true }
})
class Hot100AIAdapter extends BasePlatformAdapter {}
```

**Pros**: Self-documenting, metadata-driven
**Cons**: Requires decorator support, more complex

**Recommendation**: Pattern 2 (Auto-Discovery) with fallback to Pattern 1 for specific cases

---

## Research: Cross-Platform Data Structures

### Universal Content Model

**Challenge**: Different platforms require different fields

**Approach 1: Strict Schema** (Too restrictive)
```typescript
interface Content {
  title: string
  description: string
  url: string
  image: string  // Not all platforms support this
}
```

**Approach 2: Loose Schema** (No validation)
```typescript
interface Content {
  [key: string]: any  // Too permissive
}
```

**Approach 3: Core + Extensions** (Recommended)
```typescript
interface Content {
  // Core fields (required by most platforms)
  title: string
  description: string
  url?: string

  // Optional arrays
  images?: MediaAsset[]
  tags?: string[]

  // Platform-specific overrides
  platformOverrides?: {
    [platformId: string]: Record<string, any>
  }
}
```

**Recommendation**: Approach 3 - Core fields with platform extensions

---

## Research: Extension-Backend Communication

### Authentication Strategies

**Strategy 1: API Key in Storage** (Simple)
```typescript
// Stored in chrome.storage.local
const { apiKey } = await chrome.storage.local.get('apiKey')

// Sent with each request
fetch('https://api.com/tasks', {
  headers: { 'X-API-Key': apiKey }
})
```

**Pros**: Simple, stateless
**Cons**: Key sent with every request

**Strategy 2: Token Exchange** (More Secure)
```typescript
// Exchange API key for short-lived token
const { token } = await fetch('/api/v1/auth/extension', {
  method: 'POST',
  headers: { 'X-API-Key': apiKey }
}).then(r => r.json())

// Use token for subsequent requests
fetch('https://api.com/tasks', {
  headers: { 'Authorization': `Bearer ${token}` }
})
```

**Pros**: More secure, can revoke tokens
**Cons**: Requires token management

**Recommendation**: Strategy 1 for MVP, Strategy 2 for production

---

## Research: Content Script Injection Patterns

### Pattern 1: Declarative (manifest.json)

```json
{
  "content_scripts": [
    {
      "matches": ["*://*.hot100.ai/*"],
      "js": ["content/hot100ai-script.js"],
      "run_at": "document_idle"
    }
  ]
}
```

**Pros**: Simple, automatic
**Cons**: All scripts loaded all the time, can't control when

### Pattern 2: Programmatic (Recommended)

```typescript
// Load script only when needed
const tab = await getCurrentTab()
await chrome.scripting.executeScript({
  target: { tabId: tab.id },
  files: ['content/hot100ai-script.js']
})
```

**Pros**: On-demand, controlled
**Cons**: Manual injection required

**Recommendation**: Pattern 2 for task-based system

---

## Simplification Opportunities

### Current Complexity

1. **Profile Management**: Multiple profile managers (`profile-manager.ts`, `session-profile-manager.ts`, `collaborative-profile-manager.ts`)
2. **Cloud Sync**: Complex sync logic that may not be needed for MVP
3. **Campaign Manager**: Sophisticated scheduling but adds complexity

### Proposed Simplifications

1. **Merge Profile Managers**: Single `ProfileManager` with session support
2. **Remove Cloud Sync**: Keep profiles local for MVP
3. **Simplify Campaigns**: Basic scheduling (immediate/scheduled) only
4. **Task-First Design**: Extension just executes tasks, no orchestration

### Minimum Viable Architecture

```
API:
  - AdapterRegistry (register/get adapters)
  - TaskQueue (create/queue/complete tasks)
  - TaskAPI (REST endpoints for extension)
  - ProfileManager (session storage only)

Extension:
  - Background (service worker)
  - TaskQueue (local task management)
  - APIClient (fetch tasks, submit results)
  - PlatformScripts (one per platform, auto-loaded)
```

---

## Technology Stack Decisions

### Backend
- **Framework**: Express (existing)
- **WebSocket**: Socket.IO (existing, optional for Phase 2)
- **Database**: Supabase (existing)

### Extension
- **Build**: Vite (faster than current tsc)
- **Manifest**: V3 (required by Chrome)
- **Communication**: fetch API + chrome.runtime (simple)
- **Storage**: chrome.storage.local

### Dev Tools
- **TypeScript**: Strict mode
- **Testing**: Vitest (for extension), Playwright (for E2E)
- **Linting**: ESLint with TypeScript rules

---

## Open Questions for Discussion

1. **Priority**: Should we focus on scraping (data collection) or submission (posting content)?
2. **Authentication**: For platforms requiring login, should extension handle auth or API?
3. **Rate Limiting**: Who enforces rate limits? Extension or API?
4. **Offline Support**: Should extension work without API connection?
5. **Multi-Instance**: What if user runs extension on multiple browsers?

---

## References

- [Chrome Extension Manifest V3 Migration](https://developer.chrome.com/docs/extensions/mv3/intro/)
- [Chrome Extension Best Practices](https://developer.chrome.com/docs/extensions/mv3/patterns/)
- [Service Worker Lifecycle](https://developer.chrome.com/docs/extensions/mv3/service_workers/)
- [Content Scripts](https://developer.chrome.com/docs/extensions/mv3/content_scripts/)
- [chrome.scripting API](https://developer.chrome.com/docs/extensions/reference/scripting/)
