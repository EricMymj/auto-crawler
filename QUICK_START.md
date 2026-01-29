# Quick Start Guide: Multi-Platform Scraping System

## Overview

This is a platform-agnostic web scraping system that uses a browser extension for dynamic content scraping and an API service for task management.

## Architecture

```
┌─────────────────────┐      Polling (30s)      ┌──────────────────────┐
│  Browser Extension  │ ←────────────────────→ │   API Service        │
│  (Chrome/Edge)      │                         │  (Express + Node.js) │
└─────────────────────┘                         └──────────────────────┘
         ↓                                                  ↓
┌─────────────────────┐                         ┌──────────────────────┐
│  Platform Scripts   │                         │  Adapter Registry   │
│  - Hot100.ai        │                         │  - Auto-discovery   │
│  - ProductHunt      │                         │  - Task Queue       │
│  - Twitter          │                         │  - Results Store    │
└─────────────────────┘                         └──────────────────────┘
```

## Prerequisites

- Node.js 18+
- npm or yarn
- Chrome or Edge browser

## Installation

### 1. Clone and Install

```bash
# Install dependencies
npm install

# Build TypeScript
npm run build
```

### 2. Set Up Environment

Create a `.env` file in the root directory:

```bash
# API Configuration
PORT=4000
NODE_ENV=development

# CORS (if needed)
CORS_ORIGINS=http://localhost:3000
```

### 3. Build Browser Extension

```bash
cd browser-extension
npm run build
```

## Usage

### Starting the API Server

```bash
# From project root
npx ts-node src/api/server.ts
```

The server will start on `http://localhost:4000`

### Loading the Browser Extension

1. Open Chrome/Edge
2. Navigate to `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked"
5. Select the `browser-extension/` directory
6. Configure your API key in the extension popup

### Creating an API Key

Generate an API key for authentication:

```bash
# Format: sk-<random-string> (min 20 characters)
# Example: sk-my-app-prod-abc123xyz
```

Store the API key in the extension settings (popup → Settings).

## API Endpoints

### Create a Scraping Task

```bash
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-your-api-key" \
  -d '{
    "platformId": "hot100ai",
    "action": "scrape-list",
    "target": {
      "url": "https://www.hot100.ai"
    },
    "context": {
      "priority": 1,
      "timeout": 30000
    }
  }'
```

### Poll for Pending Tasks

```bash
curl http://localhost:4000/api/v1/scraping/tasks/pending \
  -H "X-API-Key: sk-your-api-key"
```

### Submit Scraping Results

```bash
curl -X POST http://localhost:4000/api/v1/scraping/tasks/{taskId}/result \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-your-api-key" \
  -d '{
    "taskId": "...",
    "platformId": "hot100ai",
    "success": true,
    "data": {
      "items": [...],
      "pageInfo": {...}
    },
    "timestamp": "2025-01-30T00:00:00Z",
    "executionTime": 1500
  }'
```

### Get Available Platforms

```bash
curl http://localhost:4000/api/v1/scraping/platforms \
  -H "X-API-Key: sk-your-api-key"
```

### Get Queue Statistics

```bash
curl http://localhost:4000/api/v1/scraping/stats \
  -H "X-API-Key: sk-your-api-key"
```

## Available Platforms

| Platform ID | Platform Name | Actions Supported |
|------------|---------------|-------------------|
| `hot100ai` | Hot100.ai | scrape-list, scrape-detail |
| `producthunt` | Product Hunt | scrape-list, scrape-detail |
| `twitter` | X (Twitter) | scrape-list, scrape-detail |
| `linkedin` | LinkedIn | scrape-list, scrape-detail |

## Task Actions

- **scrape-list**: Scrape a list of items from the platform
- **scrape-detail**: Scrape detailed information about a specific item
- **scrape-metrics**: Scrape metrics/analytics data

## Adding a New Platform

### 1. Create Platform Script

Create `browser-extension/src/content/{platform}/scrape.ts`:

```typescript
import { ScrapingTask } from '../../lib/api-client';
import { ScrapingResult, PlatformScript } from '../../lib/platform-registry';

export async function scrapePlatformName(task: ScrapingTask): Promise<ScrapingResult> {
  // Your scraping logic here
  return {
    items: [],
    pageInfo: {
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false
    }
  };
}

export const platformNamePlatform: PlatformScript = {
  platformId: 'platformname',
  platformName: 'Platform Name',
  urlPatterns: ['*://*.platformname.com/*'],
  scrape: scrapePlatformName,
};
```

### 2. Build Extension

```bash
cd browser-extension
npm run build
```

### 3. Update background.ts

Add the platform mapping in `browser-extension/src/background.ts`:

```typescript
const scriptFiles: Record<string, string> = {
  hot100ai: 'content/hot100ai/scrape.js',
  producthunt: 'content/producthunt/scrape.js',
  platformname: 'content/platformname/scrape.js',  // Add this
};
```

### 4. Test

```bash
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-your-api-key" \
  -d '{
    "platformId": "platformname",
    "action": "scrape-list",
    "target": {"url": "https://www.platformname.com"}
  }'
```

## Troubleshooting

### Extension not polling for tasks

- Check that the API key is set correctly
- Verify the API server is running
- Check browser console for errors
- Ensure `http://localhost:4000` is in `host_permissions`

### Tasks failing immediately

- Verify platform ID is valid
- Check that the platform script is loaded
- Review background service worker logs

### Scraping returns no results

- Platform selectors may have changed
- Check if page structure matches expected format
- Verify URL patterns match the target site
- Test selectors in browser DevTools

## Development

### Running Tests

```bash
# Integration tests
node test-integration.js

# Backend infrastructure tests
npm run test-scraping-infrastructure

# API endpoint tests
npm run test-scraping-api
```

### Project Structure

```
├── src/
│   ├── adapters/           # Platform adapters (backend)
│   ├── api/               # API routes and middleware
│   ├── services/          # Core services (queue, registry)
│   └── types/             # TypeScript type definitions
├── browser-extension/
│   ├── src/
│   │   ├── background.ts   # Service worker
│   │   ├── lib/            # API client, task queue
│   │   └── content/        # Platform scraping scripts
│   ├── manifest.json       # Extension manifest
│   └── dist/              # Compiled output
└── test-integration.js    # Integration tests
```

## Support

For issues or questions:
- Check the [CLAUDE.md](./CLAUDE.md) for detailed architecture
- Review [task_plan.md](./task_plan.md) for implementation details
- Examine browser console logs for extension errors
- Check API server logs for backend issues

## License

MIT License - See LICENSE file for details
