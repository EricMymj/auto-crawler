# 🔍 Browser Extension Debugging Guide

## Overview

The browser extension now includes comprehensive logging to help debug why automatic task triggering may not be working.

---

## 📊 What's Been Enhanced

### 1. API Client Logging (`api-client.ts`)

The `pollTasks()` method now logs:
- **Timestamp** of each poll
- **URL** being requested
- **Platform** filter (if any)
- **Number of tasks** received
- **Task IDs, platforms, and actions** (when tasks are found)
- **Any errors** that occur during polling

### 2. Task Queue Manager Logging (`task-queue.ts`)

Enhanced logging shows:
- **Startup sequence** with configuration details
- **Every poll** with timestamp and capacity info
- **Tasks added** to the queue (with IDs and platforms)
- **Processing status** (pending, processing, completed, failed)
- **Next scheduled poll** time
- **Message sending** to background script

### 3. Background Service Worker Logging (`background.ts`)

Enhanced logging shows:
- **Initialization** steps (config loading, API client setup, queue start)
- **All messages** received (with sender info)
- **Task execution** flow (tab finding/creation, script injection, scraping)
- **Success/failure** of scraping operations
- **Tab management** details

### 4. Popup Status Display (`popup-config.ts`)

New debugging sections added:
- **Extension Status** - Shows if background is running and connected
- **Queue Status** - Shows task counts (pending, processing, completed, failed)
- **Last checked** timestamp

---

## 🚀 How to Debug

### Step 1: Open the Extension Console

1. Navigate to `chrome://extensions/`
2. Find "Multi-Platform Scraper" (or your extension name)
3. Click the "Service Worker" link to open the DevTools console
4. You should see initialization logs like:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🚀 [Background] INITIALIZING EXTENSION
   └─ Timestamp: 2026-01-31T12:00:00.000Z
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
📂 [Background] Loading configuration from storage...
✅ [Background] Configuration loaded:
   └─ API URL: http://localhost:4000
   └─ API Key: sk-test-i...
   └─ Polling Interval: 30000ms
```

### Step 2: Check Initialization Status

Look for these logs:

**✅ Success:**
```
🎉 [Background] INITIALIZED SUCCESSFULLY
   └─ API server: http://localhost:4000
   └─ API key: sk-test-i...
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔄 [Task Queue] STARTING
   └─ Timestamp: 2026-01-31T12:00:01.000Z
   └─ Polling interval: 30000ms
   └─ Max concurrent: 3
```

**❌ Failure (API key not set):**
```
❌ [Background] INITIALIZATION FAILED
   └─ Error: API key not configured
```

**Solution:** Open the extension popup and set the API key.

### Step 3: Monitor Polling Activity

Every 30 seconds (or your configured interval), you should see:

```
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔍 [Task Queue] POLLING
   └─ Timestamp: 2026-01-31T12:00:31.000Z
   └─ Processing: 0/3
   └─ Available slots: 3
🔍 [API Client] Polling for tasks...
   └─ Timestamp: 2026-01-31T12:00:31.000Z
   └─ URL: http://localhost:4000/api/v1/scraping/tasks/pending
   └─ Platform: all
✅ [API Client] Poll successful
   └─ Tasks received: 0
```

**If you don't see these logs:**
- Check if the extension is initialized
- Check if polling interval is configured correctly

**If you see errors:**
```
❌ [API Client] Poll failed: Failed to fetch
```

**Solution:** Verify:
- API server is running (`npm start` in project root)
- API URL is correct (http://localhost:4000)
- API key is valid
- No CORS issues

### Step 4: Check Task Processing

When tasks are found, you should see:

```
📥 [Task Queue] Received 1 tasks from API
✅ [Task Queue] Added task 73436557... (tiktok - scrape-detail)
   └─ Added: 1, Skipped: 0
   └─ Total queue size: 1
🔧 [Task Queue] Processing queue...
   └─ Pending tasks: 1
   └─ Available slots: 3
   └─ Tasks to process: 1
⚙️  [Task Queue] Processing task: 73436557...
   └─ Platform: tiktok
   └─ Action: scrape-detail
   └─ Target: { url: 'https://www.tiktok.com/@...' }
   └─ Status changed to: processing
   └─ Sending EXECUTE_TASK message to background...
```

**If tasks are added but not processed:**
- Check if max concurrent limit is reached
- Check if tasks are stuck in "processing" state

### Step 5: Check Tab and Script Injection

When a task is executed, you should see:

```
📨 [Background] Message received: EXECUTE_TASK
   └─ Sender tab: background
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🎯 [Background] EXECUTING TASK
   └─ Task ID: 73436557-d932-4f1b-b30b-e3d4c2b2f184
   └─ Platform: tiktok
   └─ Action: scrape-detail
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
🔍 [Background] Looking for tab on tiktok...
   └─ Total tabs open: 5
   └─ Target URL pattern: https://www.tiktok.com
✅ [Background] Found existing tab:
   └─ Tab ID: 123456789
   └─ URL: https://www.tiktok.com/@zachking
⏳ [Background] Waiting for tab 123456789 to load...
✅ [Background] Tab 123456789 is ready (waited 50ms)
📜 [Background] Injecting platform script for tiktok...
   └─ Script file: content/tiktok/scrape.js
✅ [Background] Platform script injected successfully
🔧 [Background] Executing scrape function...
✅ [Background] Scrape executed, results: 1
📊 [Background] Scraping result:
   └─ Success: true
   └─ Items: 1
```

**If tab creation fails:**
```
❌ [Background] No active tab found for platform
```

**Solution:** Check browser permissions or manually open the platform URL

**If script injection fails:**
```
❌ [Background] Failed to inject platform script:
   └─ Error: Cannot access chrome:// URL
```

**Solution:** Make sure the tab is on a valid HTTP/HTTPS page, not chrome:// URL

### Step 6: Check Popup Status

1. Click the extension icon to open the popup
2. Look at the "Extension Status" section:
   ```
   ✅ Connected to Background
   📡 Running: Yes (green)
   ⏰ Checked: 12:00:45 PM
   ```

3. Look at the "Queue Status" section:
   ```
   📊 Total Tasks: 1
   ⏳ Pending: 0
   ⚙️  Processing: 1
   ✅ Completed: 0
   ❌ Failed: 0
   ```

**If it shows:**
- `❌ Background not responding` - Service worker crashed or not initialized
- `Running: No (red)` - Task queue not started

---

## 🐛 Common Issues and Solutions

### Issue 1: "API key not configured"

**Logs:**
```
❌ [Background] INITIALIZATION FAILED
   └─ Error: API key not configured
```

**Solution:**
1. Click extension icon
2. Enter API Key: `sk-test-integration-1234567890`
3. Click "💾 Save Configuration"
4. Refresh the extension at `chrome://extensions/`

### Issue 2: "Poll failed: Failed to fetch"

**Logs:**
```
❌ [API Client] Poll failed: Failed to fetch
```

**Solutions:**
- Check API server is running: `node dist/api/server.js`
- Check API URL is correct: `http://localhost:4000`
- Check for CORS issues (should be allowed in server config)
- Check network tab for specific error

### Issue 3: Tasks not being processed

**Logs show tasks received but not processed:**
```
📥 [Task Queue] Received 1 tasks from API
✅ [Task Queue] Added task 73436557...
   └─ Total queue size: 1
🔧 [Task Queue] Processing queue...
   └─ Pending tasks: 0
```

**Possible causes:**
- Task already in queue (skipped)
- Task status changed externally
- Queue processing error

**Solution:** Check popup Queue Status for task states

### Issue 4: EXECUTE_TASK message not received

**Logs:**
```
⚙️  [Task Queue] Processing task: 73436557...
   └─ Sending EXECUTE_TASK message to background...
❌ [Task Queue] Message error: The message port closed before a response was received
```

**Solution:**
- Service worker might be inactive
- Try clicking "Service Worker" link in chrome://extensions/
- Check for errors in background script

### Issue 5: Tab not found or cannot be created

**Logs:**
```
❌ [Background] No active tab found for platform
```

**Solution:**
- Manually open https://www.tiktok.com in a tab
- Check if extension has "tabs" permission
- Check if browser allows tab creation

### Issue 6: Script injection fails

**Logs:**
```
❌ [Background] Failed to inject platform script:
   └─ Error: Cannot access a chrome:// URL
```

**Solution:**
- Make sure tab is on a regular web page (not chrome://, about:, etc.)
- Navigate to the target platform URL manually if needed

---

## 📋 Testing Checklist

- [ ] Extension loads without errors in `chrome://extensions/`
- [ ] Service Worker console shows initialization success
- [ ] Popup shows "Running: Yes" in Extension Status
- [ ] Polling logs appear every 30 seconds
- [ ] Can create task via admin page or API
- [ ] Task appears in Queue Status in popup
- [ ] Task moves to "Processing" state
- [ ] Tab is found/created for the platform
- [ ] Platform script is injected successfully
- [ ] Scraping result is returned
- [ ] Result is submitted to API
- [ ] Task moves to "Completed" state

---

## 🎯 Quick Test Commands

### 1. Create a test task:
```bash
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: sk-test-integration-1234567890" \
  -d '{
    "platformId": "tiktok",
    "action": "scrape-detail",
    "target": {
      "url": "https://www.tiktok.com/@zachking"
    }
  }'
```

### 2. Check pending tasks:
```bash
curl http://localhost:4000/api/v1/scraping/tasks/pending \
  -H "X-API-Key: sk-test-integration-1234567890"
```

### 3. Check queue stats:
```bash
curl http://localhost:4000/api/v1/scraping/stats \
  -H "X-API-Key: sk-test-integration-1234567890"
```

### 4. Check results:
```bash
curl http://localhost:4000/api/v1/scraping/results \
  -H "X-API-Key: sk-test-integration-1234567890"
```

---

## 📝 Log Pattern Reference

### Emoji Legend:
- 🚀 Initialization
- ✅ Success
- ❌ Error
- ⚠️  Warning
- 🔍 Polling/Searching
- 📥 Incoming data
- 📤 Outgoing data
- ⚙️  Processing
- 📊 Statistics
- 🔄 Queue operations
- 📂 Storage operations
- 🔌 Connections
- 🎯 Task execution
- 📜 Scripts
- ⏳ Waiting
- ⏰ Timing
- 🔧 Configuration
- 📨 Messages
- 🌐 Network

### Log Sections:
- `[Background]` - Background service worker
- `[Task Queue]` - Task queue manager
- `[API Client]` - API client
- `[Popup]` - Extension popup

---

## 🔗 Related Files

- `browser-extension/src/background.ts` - Service worker
- `browser-extension/src/lib/task-queue.ts` - Task queue manager
- `browser-extension/src/lib/api-client.ts` - API client
- `browser-extension/src/popup-config.ts` - Popup interface
- `browser-extension/popup-config.html` - Popup UI

---

**Last Updated:** 2026-01-31
