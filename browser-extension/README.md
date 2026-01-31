# Multi-Platform Scraper Browser Extension

A Chrome extension for automated web scraping across multiple platforms (TikTok, Product Hunt, Hot100.ai).

## Architecture

The extension consists of three main components:

### 1. Background Service Worker (`dist/background.js`)
- Polls the backend API for scraping tasks
- Manages task queue with retry logic
- Injects platform-specific content scripts
- Handles communication between popup and content scripts

### 2. Popup UI (`popup-config.html`)
- Configuration interface for API settings
- Displays task statistics and queue status
- Allows testing API connection

### 3. Platform Content Scripts (`dist/content/*/scrape.js`)
- Platform-specific scraping logic
- Auto-register as global handlers on `window.__{platformId}_scraper__`
- Execute scraping in page context

## Building

```bash
# Install dependencies
npm install

# Build all extension files
npm run build

# Clean build artifacts
npm run clean

# Watch mode (TypeScript only)
npm run watch
```

## Build System

The extension uses **esbuild** for bundling (not plain TypeScript compiler):

- **Background script**: Bundled as ES module for Manifest V3
- **Popup script**: Bundled as IIFE
- **Content scripts**: Compiled as IIFE (no exports)
- **Library files**: Bundled as IIFE for internal use

## Installation

1. Build the extension: `npm run build`
2. Open Chrome and navigate to `chrome://extensions/`
3. Enable "Developer mode"
4. Click "Load unpacked"
5. Select the `browser-extension/` directory

## Configuration

1. Click the extension icon to open the popup
2. Enter your API server URL (default: `http://localhost:4000`)
3. Enter your API key
4. Set polling interval (10-300 seconds)
5. Click "Save Configuration"
6. Click "Test Connection" to verify

## Supported Platforms

| Platform | Platform ID | URL Pattern |
|----------|-------------|-------------|
| Hot100.ai | `hot100ai` | `*://*.hot100.ai/*` |
| Product Hunt | `producthunt` | `*://*.producthunt.com/*` |
| TikTok | `tiktok` | `*://*.tiktok.com/*` |

## Adding a New Platform

1. Create a new scraper file: `src/content/{platform}/scrape.ts`

```typescript
import { ScrapingTask } from '../../lib/api-client';
import { ScrapingResult, PlatformScript } from '../../lib/platform-registry';

export async function scrape{Platform}Name(task: ScrapingTask): Promise<ScrapingResult> {
  // Your scraping logic here
  return {
    items: [...],
    pageInfo: { currentPage: 1, totalPages: 1, hasNextPage: false },
  };
}

// Platform registration (no export - uses global registration)
const {platformName}Platform: PlatformScript = {
  platformId: '{platformId}',
  platformName: '{Platform Display Name}',
  urlPatterns: ['*://*.{platform}.com/*'],
  scrape: scrape{Platform}Name,
};

// Auto-register on load
if (typeof window !== 'undefined') {
  (window as any).__{platformId}_scraper__ = {platformName}Platform;
  console.log('✅ {Platform} scraper loaded');
}
```

2. Update `build-bundle.js` to include the new script:
```javascript
const contentScripts = [
  'src/content/hot100ai/scrape.ts',
  'src/content/producthunt/scrape.ts',
  'src/content/tiktok/scrape.ts',
  'src/content/{platform}/scrape.ts', // Add this line
];
```

3. Update `manifest.json` to add:
   - Host permission for the platform
   - Web accessible resource path
   - Background script mapping

4. Build and reload the extension

## File Structure

```
browser-extension/
├── manifest.json           # Extension manifest
├── package.json            # NPM configuration
├── tsconfig.json          # TypeScript configuration
├── build-bundle.js        # Build script (esbuild)
├── popup-config.html      # Popup UI
├── src/
│   ├── background.ts      # Service worker
│   ├── popup-config.ts    # Popup logic
│   ├── lib/
│   │   ├── api-client.ts  # API communication
│   │   ├── task-queue.ts  # Task queue manager
│   │   └── platform-registry.ts  # Platform registry
│   └── content/
│       ├── base/
│       │   └── scraping-interface.ts  # Base interfaces
│       ├── hot100ai/
│       │   └── scrape.ts
│       ├── producthunt/
│       │   └── scrape.ts
│       └── tiktok/
│           └── scrape.ts
├── dist/                  # Compiled output
└── icons/                 # Extension icons (to be added)
```

## Debugging

### View Logs

1. **Background script**:
   - Go to `chrome://extensions/`
   - Find "Multi-Platform Scraper"
   - Click "Service worker" link to open DevTools

2. **Content script**:
   - Open DevTools on the target webpage (F12)
   - Check console for scraper logs

3. **Popup**:
   - Right-click the extension popup
   - Select "Inspect"

### Common Issues

**Extension not loading tasks:**
- Check API key is configured in popup
- Verify API server is running
- Check background console for errors
- Verify host_permissions include your API server

**Content script not injecting:**
- Check web_accessible_resources in manifest
- Verify content script file exists in `dist/`
- Check background console for injection errors

**Platform scraper not found:**
- Open DevTools on the target page
- Check if `window.__{platformId}_scraper__` exists
- Verify content script compiled correctly
- Check for JavaScript errors in console

## Development Notes

### Content Scripts Must Not Use ES Exports

Content scripts are injected into web pages and cannot use ES module syntax. The platform scrapers register themselves globally instead:

```typescript
// ❌ Wrong - will cause syntax error when injected
export const platform = { ... };

// ✅ Correct - registers globally
const platform = { ... };
if (typeof window !== 'undefined') {
  window.__platformId__scraper__ = platform;
}
```

### Build Process

The build process uses esbuild with different configurations:

| File Type | Format | Bundle | Why |
|-----------|--------|--------|-----|
| Background | ESM | Yes | Manifest V3 requires modules |
| Popup | IIFE | Yes | Runs in extension context |
| Content scripts | IIFE | No | Injected into web pages |
| Lib files | IIFE | Yes | Internal dependencies |

### Type Safety

Even though content scripts don't use exports, TypeScript types are still used for development. The build system strips the type information during compilation.

## Security Considerations

- API keys are stored in `chrome.storage.local` (not encrypted)
- Only localhost and specific domains are in host_permissions
- Content scripts only run on explicitly listed domains
- No sensitive data is logged to console in production

## License

MIT
