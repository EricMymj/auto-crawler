# Browser Extension Testing Guide

This guide provides comprehensive testing instructions for the Multi-Platform Scraper browser extension.

## Automated Tests

### Build Verification
```bash
# Run build verification tests
node test-extension-build.js
```

This verifies:
- ✅ All required files exist
- ✅ manifest.json is valid
- ✅ Content scripts have no exports (properly bundled)
- ✅ Global registration pattern is correct
- ✅ Script paths use `dist/` prefix

## Manual Testing Steps

### 1. Load Extension in Chrome

1. Open Chrome browser
2. Navigate to `chrome://extensions/`
3. Enable **"Developer mode"** (toggle in top-right corner)
4. Click **"Load unpacked"** button
5. Navigate to and select the `browser-extension/` directory
6. Extension should appear as "Multi-Platform Scraper"

**Expected Result:**
- Extension loads without errors
- Extension icon appears in toolbar
- No error notifications shown

---

### 2. Test Service Worker Initialization

1. On the Extensions page, find "Multi-Platform Scraper"
2. Click the **"Service worker"** blue link
3. A DevTools window should open

**Expected Console Output:**
```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚀 [Background] INITIALIZING EXTENSION
   └─ Timestamp: [timestamp]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📂 [Background] Loading configuration from storage...
❌ [Background] INITIALIZATION FAILED
   └─ Error: API key not configured
```

**Note:** The error is **expected** on first load since we haven't configured the API yet.

---

### 3. Configure Extension Settings

1. Click the extension icon in toolbar
2. Popup should appear with:
   - API Server URL (default: `http://localhost:4000`)
   - API Key field
   - Polling Interval field
   - Save Configuration button
   - Test Connection button
   - Task Statistics section

3. Enter your API configuration:
   ```
   API Server URL: http://localhost:4000
   API Key: sk-test-integration-1234567890
   Polling Interval: 30
   ```

4. Click **"💾 Save Configuration"**

5. Click **"🔍 Test Connection"**

**Expected Result:**
- Status shows: "✅ Connected! Found X platforms"
- Extension Status shows: "✅ Connected to Background"
- Queue Status shows: "📊 Total Tasks: 0"

---

### 4. Verify Service Worker Re-initialization

1. Go back to the Service Worker DevTools
2. Console should show:
```
🎉 [Background] INITIALIZED SUCCESSFULLY
   └─ API server: http://localhost:4000
   └─ API key: sk-test-inte...
```

3. Verify polling started:
```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔄 [Task Queue] STARTING
   └─ Timestamp: [timestamp]
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔍 [Task Queue] POLLING
```

---

### 5. Test Task Creation and Polling

#### Option A: Using curl (if API server is running)

```bash
# Create a test task
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-test-integration-1234567890" \
  -d '{
    "platformId": "hot100ai",
    "action": "scrape-list",
    "target": {
      "url": "https://www.hot100.ai"
    },
    "context": {
      "priority": 1,
      "timeout": 30000,
      "retryCount": 0,
      "maxRetries": 3
    }
  }'
```

#### Option B: Using Node.js test script

```bash
node test-extension-connection.js
```

**Expected Service Worker Console:**
```
📥 [Task Queue] Received 1 tasks from API
✅ [Task Queue] Added task [id]... (hot100ai - scrape-list)
⚙️  [Task Queue] Processing task: [id]...
🎯 [Background] EXECUTING TASK
```

---

### 6. Test Content Script Injection

1. Open a new tab and navigate to `https://www.tiktok.com`
2. Open DevTools (F12) on that tab
3. Console should show (after task is created):

```
🔍 Scraping page for task: {id}
✅ TikTok scraper loaded
```

4. Check global registration:
```javascript
// Run in DevTools console
window.__tiktok_scraper__
```

**Expected Result:**
```javascript
{
  platformId: "tiktok",
  platformName: "TikTok",
  urlPatterns: ["*://*.tiktok.com/*", "*://tiktok.com/*"],
  scrape: ƒ scrape()
}
```

---

### 7. Test Scraping Execution

1. With a TikTok tab open and content script loaded
2. Service Worker should inject and execute scraper

**Expected Service Worker Console:**
```
🎯 [Background] EXECUTING TASK
   └─ Platform: tiktok
   └─ Action: scrape-list
📜 [Background] Injecting platform script for tiktok...
✅ [Background] Platform script injected
🔧 [Background] Executing scrape function...
✅ [Background] Scraping result:
   └─ Success: true
   └─ Items: 1
```

**Expected DevTools Console (on TikTok page):**
```
🔍 Scraping TikTok profile for task: {id}
✅ Successfully extracted TikTok profile: [username]
   Followers: [count]
   Videos: [count]
   Playlists: [count]
```

---

## Common Issues and Solutions

### Issue 1: "Extension manifest is not valid JSON"

**Solution:**
```bash
cd browser-extension
npm run build
```

### Issue 2: "Service worker not responding"

**Causes:**
- API server not running
- Incorrect API configuration
- Network blocking localhost

**Solution:**
1. Verify API server is running: `curl http://localhost:4000/api/v1/scraping/platforms`
2. Check extension popup configuration
3. Look for errors in Service Worker console

### Issue 3: "Content script not found"

**Cause:** Build hasn't run or dist/ folder is incomplete

**Solution:**
```bash
cd browser-extension
npm run clean
npm run build
```

### Issue 4: "Platform scraper not loaded"

**Cause:** Content script injection failed

**Debug Steps:**
1. Check Service Worker console for injection errors
2. Verify file exists: `dist/content/{platform}/scrape.js`
3. Check manifest `web_accessible_resources`
4. Manually test: Open DevTools on target page, run `window.__{platformId}_scraper__`

### Issue 5: "Tab did not load within timeout"

**Cause:** Slow network or heavy page

**Solution:**
- Increase timeout in `src/background.ts` `waitForTabReady()` function
- Or navigate to the page manually first before creating task

---

## Debugging Checklist

### Service Worker (chrome://extensions/ → Service Worker)
- [ ] No errors on initialization
- [ ] API configuration loaded correctly
- [ ] Polling started successfully
- [ ] Tasks received from API
- [ ] Content script injection succeeded

### Popup (Extension icon)
- [ ] Configuration saves correctly
- [ ] Test connection succeeds
- [ ] Extension status shows "Connected to Background"
- [ ] Queue status displays correctly
- [ ] Refresh Statistics works

### Content Scripts (DevTools on target page)
- [ ] No injection errors
- [ ] `window.__{platformId}_scraper__` exists
- [ ] Scraper has correct platformId and platformName
- [ ] `scrape()` function is callable

---

## Performance Tests

### Polling Behavior
1. Check Service Worker console
2. Verify polls occur every ~30 seconds
3. Check for excessive API calls

### Memory Usage
1. Open Chrome Task Manager (Shift + Esc)
2. Find "Multi-Platform Scraper" background page
3. Monitor memory over time
4. Should remain stable (< 50MB typical)

### Tab Management
1. Create multiple tasks for different platforms
2. Verify tabs are created/reused correctly
3. Check that tabs don't accumulate unnecessarily

---

## Integration Test Script

Create a simple test file to verify end-to-end functionality:

```javascript
// test-extension-e2e.js
const http = require('http');

const API_URL = 'http://localhost:4000';
const API_KEY = 'sk-test-integration-1234567890';

async function testExtension() {
  console.log('🧪 Extension E2E Test\n');

  // 1. Create a task
  console.log('1. Creating test task...');
  const task = await createTask({
    platformId: 'tiktok',
    action: 'scrape-list',
    target: { url: 'https://www.tiktok.com' }
  });
  console.log(`✅ Task created: ${task.id}\n`);

  // 2. Poll for status
  console.log('2. Polling for task status...');
  let status = await getTaskStatus(task.id);
  console.log(`   Status: ${status.task.status}\n`);

  // 3. Wait for completion (or timeout)
  console.log('3. Waiting for completion...');
  let attempts = 0;
  while (status.task.status === 'pending' && attempts < 10) {
    await sleep(5000);
    status = await getTaskStatus(task.id);
    console.log(`   Status: ${status.task.status} (${attempts + 1}/10)`);
    attempts++;
  }

  if (status.result) {
    console.log(`✅ Task completed!`);
    console.log(`   Items: ${status.result.data?.items?.length || 0}`);
  } else {
    console.log(`⏳ Task status: ${status.task.status}`);
    console.log(`   Open a TikTok tab to trigger scraping`);
  }
}

function createTask(data) {
  return new Promise((resolve, reject) => {
    const options = {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-API-Key': API_KEY
      }
    };

    const req = http.request(`${API_URL}/api/v1/scraping/tasks`, options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve(JSON.parse(body).task));
    });

    req.on('error', reject);
    req.write(JSON.stringify(data));
    req.end();
  });
}

function getTaskStatus(taskId) {
  return new Promise((resolve, reject) => {
    http.get(`${API_URL}/api/v1/scraping/tasks/${taskId}`, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => resolve(JSON.parse(body)));
    }).on('error', reject);
  });
}

function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

testExtension().catch(console.error);
```

Run with:
```bash
node test-extension-e2e.js
```

---

## Success Criteria

✅ **Extension is working correctly when:**
- Loads without errors in chrome://extensions/
- Service Worker initializes successfully
- Popup configuration saves and loads correctly
- Test connection succeeds
- Tasks are polled from API
- Content scripts inject without errors
- Scraping executes and returns results
- Results are submitted back to API
- No memory leaks or performance degradation

---

## Additional Resources

- [Chrome Extension Manifest V3](https://developer.chrome.com/docs/extensions/mv3/)
- [Chrome Scripting API](https://developer.chrome.com/docs/extensions/reference/scripting/)
- [Service Worker Lifecycle](https://developer.chrome.com/docs/extensions/mv3/service_workers/)
- [Extension Testing Best Practices](https://developer.chrome.com/docs/extensions/mv3/testing/)
