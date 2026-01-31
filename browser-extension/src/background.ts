/**
 * Background Service Worker
 * Manifest V3 background script for the scraping extension
 * Coordinates task polling and execution
 */

import { APIClient } from './lib/api-client';
import { TaskQueueManager } from './lib/task-queue';

// Global instances
let apiClient: APIClient | null = null;
let taskQueue: TaskQueueManager | null = null;
let isInitialized = false;
let initPromise: Promise<void> | null = null;

/**
 * Initialize extension on installation or startup
 */
async function initialize(): Promise<void> {
  // Prevent multiple simultaneous initializations
  if (initPromise) {
    console.log('⏳ [Background] Initialization already in progress, waiting...');
    return initPromise;
  }

  // If already initialized, just return
  if (isInitialized && apiClient && taskQueue) {
    console.log('✅ [Background] Already initialized, skipping');
    return;
  }

  // Create initialization promise
  initPromise = (async () => {
    const timestamp = new Date().toISOString();
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`🚀 [Background] INITIALIZING EXTENSION`);
    console.log(`   └─ Timestamp: ${timestamp}`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    try {
      // Stop existing task queue if running
      if (taskQueue) {
        console.log('🛑 [Background] Stopping existing task queue...');
        taskQueue.stop();
        taskQueue = null;
      }

      // Load configuration from storage
      console.log(`📂 [Background] Loading configuration from storage...`);
      const config = await loadConfig();

      console.log(`✅ [Background] Configuration loaded:`);
      console.log(`   └─ API URL: ${config.apiURL || 'http://localhost:4000'}`);
      console.log(`   └─ API Key: ${config.apiKey ? config.apiKey.substring(0, 10) + '...' : 'NOT SET'}`);
      console.log(`   └─ Polling Interval: ${config.pollingInterval || 30000}ms`);

      if (!config.apiKey) {
        throw new Error('API key not configured');
      }

      // Initialize API client
      console.log(`🔌 [Background] Initializing API client...`);
      apiClient = new APIClient({
        baseURL: config.apiURL || 'http://localhost:4000',
        apiKey: config.apiKey!,
        pollingInterval: config.pollingInterval || 30000,
        timeout: 30000,
      });
      console.log(`✅ [Background] API client initialized`);

      // Initialize task queue
      console.log(`📋 [Background] Initializing task queue...`);
      taskQueue = new TaskQueueManager(
        apiClient,
        executeTaskInContentScript, // Pass the executor function
        {
          maxConcurrent: 3,
          pollingInterval: config.pollingInterval || 30000,
          retryDelay: 60000,
        }
      );
      console.log(`✅ [Background] Task queue initialized`);

      // Start polling for tasks
      console.log(`▶️  [Background] Starting task queue...`);
      await taskQueue.start();
      console.log(`✅ [Background] Task queue started`);

      isInitialized = true;

      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.log('🎉 [Background] INITIALIZED SUCCESSFULLY');
      console.log(`   └─ API server: ${config.apiURL || 'http://localhost:4000'}`);
      console.log(`   └─ API key: ${config.apiKey?.substring(0, 10)}...`);
      console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      // Show notification
      showNotification('Extension Started', 'Ready to scrape tasks!');
    } catch (error) {
      console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
      console.error('❌ [Background] INITIALIZATION FAILED');
      console.error(`   └─ Error: ${error instanceof Error ? error.message : String(error)}`);
      console.error('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

      if (error instanceof Error && error.message.includes('API key')) {
        showNotification(
          'Setup Required',
          'Please set your API key in the extension popup.',
          true
        );
      }
      // Re-throw so caller knows initialization failed
      throw error;
    } finally {
      initPromise = null;
    }
  })();

  return initPromise;
}

/**
 * Load configuration from chrome.storage
 */
async function loadConfig(): Promise<{
  apiURL?: string;
  apiKey?: string;
  pollingInterval?: number;
}> {
  return new Promise((resolve) => {
    chrome.storage.local.get(
      ['apiURL', 'apiKey', 'pollingInterval'],
      (result) => {
        resolve(result as any);
      }
    );
  });
}

/**
 * Save configuration to chrome.storage
 */
async function saveConfig(config: {
  apiURL?: string;
  apiKey?: string;
  pollingInterval?: number;
}): Promise<void> {
  return new Promise((resolve) => {
    chrome.storage.local.set(config, () => {
      console.log('✅ Configuration saved');
      resolve();
    });
  });
}

/**
 * Show browser notification
 */
function showNotification(
  title: string,
  message: string,
  requiresAction: boolean = false
): void {
  chrome.notifications.create({
    type: 'basic',
    iconUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', // Simple 1x1 transparent PNG
    title: title,
    message: message,
    requireInteraction: requiresAction,
  });
}

/**
 * Handle message from content scripts or popup
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const timestamp = new Date().toISOString();
  console.log(`📨 [Background] Message received: ${message.type}`);
  console.log(`   └─ Timestamp: ${timestamp}`);
  console.log(`   └─ Sender tab: ${sender.tab?.id || 'background'}`);
  console.log(`   └─ Message:`, message);

  switch (message.type) {
    case 'GET_STATUS':
      // Get queue status
      if (taskQueue) {
        const status = taskQueue.getStatus();
        sendResponse({ success: true, status });
      } else {
        sendResponse({ success: false, error: 'Not initialized' });
      }
      break;

    case 'START_POLLING':
      // Start polling for tasks
      if (taskQueue) {
        taskQueue.start();
        sendResponse({ success: true });
      } else {
        sendResponse({ success: false, error: 'Not initialized' });
      }
      break;

    case 'STOP_POLLING':
      // Stop polling
      if (taskQueue) {
        taskQueue.stop();
        sendResponse({ success: true });
      } else {
        sendResponse({ success: false, error: 'Not initialized' });
      }
      break;

    case 'CLEAR_TASKS':
      // Clear completed tasks
      if (taskQueue) {
        const cleared = taskQueue.clearCompleted();
        sendResponse({ success: true, cleared });
      } else {
        sendResponse({ success: false, error: 'Not initialized' });
      }
      break;

    case 'TASK_COMPLETED':
      // Task completed by content script
      if (taskQueue && message.taskId && message.result) {
        taskQueue.completeTask(message.taskId, message.result)
          .then(() => {
            sendResponse({ success: true });
          })
          .catch((error) => {
            sendResponse({ success: false, error: error.message });
          });
        return true; // Async response
      }
      sendResponse({ success: false, error: 'Invalid message' });
      break;

    case 'TASK_FAILED':
      // Task failed
      if (taskQueue && message.taskId && message.error) {
        // Let task queue handle failure
        sendResponse({ success: true });
      } else {
        sendResponse({ success: false, error: 'Invalid message' });
      }
      break;

    case 'GET_PLATFORMS':
      // Get available platforms
      if (apiClient) {
        apiClient.getPlatforms()
          .then((platforms) => {
            sendResponse({ success: true, platforms });
          })
          .catch((error) => {
            sendResponse({ success: false, error: error.message });
          });
        return true; // Async response
      }
      sendResponse({ success: false, error: 'Not initialized' });
      break;

    case 'GET_STATS':
      // Get statistics
      if (apiClient) {
        apiClient.getStats()
          .then((stats) => {
            sendResponse({ success: true, stats });
          })
          .catch((error) => {
            sendResponse({ success: false, error: error.message });
          });
        return true; // Async response
      }
      sendResponse({ success: false, error: 'Not initialized' });
      break;

    case 'UPDATE_CONFIG':
      // Update configuration
      saveConfig(message.config)
        .then(async () => {
          // Reset initialized flag so initialize() will run
          isInitialized = false;

          // Re-initialize with new config
          try {
            await initialize();
            sendResponse({ success: true });
          } catch (error) {
            sendResponse({
              success: false,
              error: error instanceof Error ? error.message : String(error)
            });
          }
        })
        .catch((error) => {
          sendResponse({ success: false, error: error.message });
        });
      return true; // Async response
      break;

    case 'GET_CONFIG':
      // Get current configuration
      loadConfig().then((config) => {
        sendResponse({ success: true, config });
      });
      return true; // Async response
      break;

    default:
      sendResponse({ success: false, error: 'Unknown message type' });
  }

  return false; // Default synchronous response
});

/**
 * Execute a task in the content script
 */
async function executeTaskInContentScript(task: any, _tabId?: number): Promise<any> {
  const timestamp = new Date().toISOString();
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
  console.log(`🎯 [Background] EXECUTING TASK`);
  console.log(`   └─ Task ID: ${task.id}`);
  console.log(`   └─ Timestamp: ${timestamp}`);
  console.log(`   └─ Platform: ${task.platformId}`);
  console.log(`   └─ Action: ${task.action}`);
  console.log(`   └─ Target:`, task.target);
  console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

  try {
    // Find the active tab for the platform
    console.log(`🔍 [Background] Looking for tab on ${task.platformId}...`);
    const tab = await findOrCreateTabForTask(task);

    if (!tab || !tab.id) {
      throw new Error('No active tab found for platform');
    }

    console.log(`✅ [Background] Tab found/created:`);
    console.log(`   └─ Tab ID: ${tab.id}`);
    console.log(`   └─ URL: ${tab.url}`);
    console.log(`   └─ Status: ${tab.status}`);

    // Wait for tab to be ready
    console.log(`⏳ [Background] Waiting for tab to be ready...`);
    await waitForTabReady(tab.id, task.platformId);
    console.log(`✅ [Background] Tab is ready`);

    // Inject platform-specific scraper script first
    console.log(`📜 [Background] Injecting platform script for ${task.platformId}...`);
    await injectPlatformScript(tab.id, task.platformId);
    console.log(`✅ [Background] Platform script injected`);

    // Wait a bit for the script to register itself globally
    // This fixes a race condition where we try to use the scraper before it's registered
    console.log(`⏳ [Background] Waiting for scraper to register...`);
    await new Promise(resolve => setTimeout(resolve, 100));
    console.log(`✅ [Background] Scraper ready`);

    // Verify the scraper is available
    const checkScraper = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (platformId: string) => {
        return typeof (window as any)[`__${platformId}_scraper__`] !== 'undefined';
      },
      args: [task.platformId],
    });

    if (!checkScraper?.[0]?.result) {
      throw new Error(`Platform scraper not loaded for: ${task.platformId}. Try reloading the page.`);
    }

    console.log(`✅ [Background] Platform scraper verified`);

    // Then inject and execute the scraping logic
    console.log(`🔧 [Background] Executing scrape function...`);
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrapePage,
      args: [task],
    });

    console.log(`✅ [Background] Scrape executed, results:`, results?.length);

    // Return the scraping result
    const result = results?.[0]?.result;

    if (result) {
      console.log(`📊 [Background] Scraping result:`);
      console.log(`   └─ Success: ${result.success}`);
      console.log(`   └─ Items: ${result.data?.items?.length || 0}`);
      if (result.data?.items?.length > 0) {
        console.log(`   └─ First item:`, result.data.items[0]);
      }
    } else {
      console.warn(`⚠️  [Background] No result returned from scraping`);
    }

    return result;
  } catch (error) {
    console.error(`❌ [Background] Error executing task ${task.id}:`, error);
    console.error(`   └─ Error message: ${error instanceof Error ? error.message : String(error)}`);
    console.error(`   └─ Stack: ${error instanceof Error ? error.stack : 'N/A'}`);
    throw error;
  }
}

/**
 * Inject platform-specific scraper script
 */
async function injectPlatformScript(tabId: number, platformId: string): Promise<void> {
  console.log(`📜 [Background] Loading platform script...`);
  console.log(`   └─ Platform: ${platformId}`);
  console.log(`   └─ Tab ID: ${tabId}`);

  // Map platform IDs to script files (relative to extension root, must include dist/ prefix)
  const scriptFiles: Record<string, string> = {
    hot100ai: 'dist/content/hot100ai/scrape.js',
    producthunt: 'dist/content/producthunt/scrape.js',
    tiktok: 'dist/content/tiktok/scrape.js',
    'tiktok-explore': 'dist/content/tiktok/explore.js',
    'tiktok-explore-integrated': 'dist/content/tiktok/explore-integrated.js',
  };

  const scriptFile = scriptFiles[platformId];

  if (!scriptFile) {
    console.warn(`⚠️  [Background] No script file defined for platform: ${platformId}`);
    return;
  }

  console.log(`   └─ Script file: ${scriptFile}`);

  try {
    // Inject the platform script
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [scriptFile],
    });

    console.log(`✅ [Background] Platform script injected successfully`);
  } catch (error) {
    console.error(`❌ [Background] Failed to inject platform script:`);
    console.error(`   └─ Error: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}

/**
 * Wait for tab to be ready (page loaded)
 * @param tabId The tab ID to wait for
 * @param platformId Platform ID for platform-specific timeouts
 */
async function waitForTabReady(tabId: number, platformId?: string): Promise<void> {
  const startTime = Date.now();

  // Platform-specific timeouts (in milliseconds)
  const platformTimeouts: Record<string, number> = {
    tiktok: 30000,        // TikTok can be slow with lazy loading
    'tiktok-explore': 30000, // TikTok explore page similar to regular profiles
    'tiktok-explore-integrated': 300000, // Integrated scraper takes longer (5 min for 10 profiles)
    producthunt: 15000,  // Product Hunt has lots of content
    hot100ai: 10000,       // Hot100.ai is relatively fast
    default: 20000,         // Default 20 seconds
  };

  const timeout = platformId ? (platformTimeouts[platformId] || platformTimeouts.default) : platformTimeouts.default;
  const checkInterval = 200;

  console.log(`⏳ [Background] Waiting for tab ${tabId} to load...`);
  console.log(`   └─ Platform: ${platformId || 'unknown'}`);
  console.log(`   └─ Timeout: ${timeout}ms`);

  while (Date.now() - startTime < timeout) {
    try {
      const tab = await chrome.tabs.get(tabId);

      // Check if tab still exists (might have been closed)
      if (!tab) {
        throw new Error(`Tab ${tabId} was closed`);
      }

      if (tab.status === 'complete') {
        const elapsed = Date.now() - startTime;
        console.log(`✅ [Background] Tab ${tabId} is ready (waited ${elapsed}ms)`);
        return;
      }

      // Log progress every 5 seconds
      const elapsed = Date.now() - startTime;
      if (elapsed > 0 && elapsed % 5000 < 200) {
        console.log(`⏳ [Background] Still waiting for tab ${tabId}... (${elapsed}/${timeout}ms)`);
      }
    } catch (error) {
      // Tab might have been closed
      throw new Error(`Tab ${tabId} error: ${error instanceof Error ? error.message : String(error)}`);
    }

    // Wait before checking again
    await new Promise(resolve => setTimeout(resolve, checkInterval));
  }

  const elapsed = Date.now() - startTime;
  throw new Error(`Tab ${tabId} did not load within ${timeout}ms (waited ${elapsed}ms). The page might be slow or blocked by anti-bot measures. Try navigating manually first.`);
}

/**
 * Find or create a tab for the task
 */
async function findOrCreateTabForTask(task: any): Promise<chrome.tabs.Tab | undefined> {
  console.log(`🔎 [Background] Finding or creating tab for task...`);
  console.log(`   └─ Platform: ${task.platformId}`);

  // Get the actual target URL from the task
  const targetURL = task.target?.url;

  if (!targetURL) {
    throw new Error(`Task has no target URL: ${JSON.stringify(task.target)}`);
  }

  console.log(`   └─ Target URL: ${targetURL}`);

  // Get all tabs
  const tabs = await chrome.tabs.query({});
  console.log(`   └─ Total tabs open: ${tabs.length}`);

  // Look for an existing tab with the exact same URL
  const exactMatchTab = tabs.find((tab) => tab.url === targetURL);

  if (exactMatchTab) {
    console.log(`✅ [Background] Found tab with exact URL match:`);
    console.log(`   └─ Tab ID: ${exactMatchTab.id}`);
    console.log(`   └─ URL: ${exactMatchTab.url}`);
    console.log(`   └─ Status: ${exactMatchTab.status}`);
    return exactMatchTab;
  }

  // Look for tabs on the same platform that we can reuse
  const platformURLs: Record<string, string> = {
    hot100ai: 'https://www.hot100.ai',
    producthunt: 'https://www.producthunt.com',
    twitter: 'https://twitter.com',
    linkedin: 'https://www.linkedin.com',
    tiktok: 'https://www.tiktok.com',
    'tiktok-explore': 'https://www.tiktok.com/explore',
    'tiktok-explore-integrated': 'https://www.tiktok.com/explore',
  };

  const platformBaseURL = platformURLs[task.platformId];
  const platformTabs = tabs.filter((tab) => tab.url && tab.url.includes(platformBaseURL));

  if (platformTabs.length > 0) {
    // Prefer complete tabs that we can navigate
    const readyTab = platformTabs.find(tab => tab.status === 'complete');
    const tabToReuse = readyTab || platformTabs[0];

    console.log(`🔄 [Background] Reusing existing platform tab:`);
    console.log(`   └─ Tab ID: ${tabToReuse.id}`);
    console.log(`   └─ Current URL: ${tabToReuse.url}`);
    console.log(`   └─ Navigating to: ${targetURL}`);

    // Navigate the tab to the new target URL
    await chrome.tabs.update(tabToReuse.id, {
      url: targetURL,
      active: false  // Keep in background
    });

    console.log(`✅ [Background] Tab navigation initiated`);
    return tabToReuse;
  }

  // Create new tab
  console.log(`➕ [Background] No existing tab found, creating new tab...`);
  const newTab = await chrome.tabs.create({
    url: targetURL,
    active: false  // Keep in background to avoid disturbing user
  });
  console.log(`✅ [Background] New tab created:`);
  console.log(`   └─ Tab ID: ${newTab.id}`);

  // The URL might not be set immediately for newly created tabs
  if (newTab.url) {
    console.log(`   └─ URL: ${newTab.url}`);
  } else {
    console.log(`   └─ URL: Loading... (will be available after page loads)`);
  }

  return newTab;
}

/**
 * Scraping function to be injected into content script
 * This function runs in the context of the web page
 */
function scrapePage(task: any): any {
  console.log('🔍 Scraping page for task:', task);

  // Check if platform scraper is available in global scope
  const platformScraper = (window as any)[`__${task.platformId}_scraper__`];

  if (!platformScraper) {
    throw new Error(`Platform scraper not loaded for: ${task.platformId}`);
  }

  // Execute the platform-specific scraper
  return platformScraper.scrape(task);
}

/**
 * Handle extension installation
 */
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log('📦 Extension installed/updated');
  console.log(`   └─ Reason: ${details.reason}`);

  // Only initialize on install, not on every update
  // This prevents duplicate initialization when the extension is reloaded
  if (details.reason === 'install') {
    await initialize();
  } else if (details.reason === 'update') {
    // On update, reinitialize to pick up any changes
    console.log('🔄 Extension updated, reinitializing...');
    await initialize();
  }
});

/**
 * Handle extension startup (browser restart)
 */
chrome.runtime.onStartup.addListener(async () => {
  console.log('🔄 Extension started (browser restart)');

  // Initialize on browser startup
  await initialize();
});

/**
 * Handle service worker activation (when service worker wakes up)
 */
chrome.runtime.onSuspendCanceled?.addListener(() => {
  console.log('🔄 [Background] Service worker resumed from suspension');
  // Task queue should continue polling automatically
});

/**
 * Handle service worker suspension (before being stopped)
 */
chrome.runtime.onSuspend?.addListener(() => {
  console.log('⏸️ [Background] Service worker suspending');

  // Stop polling to save resources
  if (taskQueue) {
    taskQueue.stop();
  }

  // Note: We don't clear apiClient or taskQueue as they'll be reused on resume
});

/**
 * Handle alarm (for periodic tasks)
 */
chrome.alarms.onAlarm.addListener((alarm) => {
  console.log('⏰ Alarm triggered:', alarm.name);

  if (alarm.name === 'poll-tasks') {
    // This is handled by the task queue's internal polling
  }
});

/**
 * Handle notifications click
 */
chrome.notifications.onClicked.addListener((notificationId) => {
  console.log('🔔 Notification clicked:', notificationId);

  // Open popup when notification clicked
  try {
    chrome.action.openPopup();
  } catch (error) {
    console.warn('⚠️  Could not open popup:', error);
  }
});

// Export for testing
if (typeof globalThis !== 'undefined') {
  (globalThis as any).extensionAPI = {
    initialize,
    taskQueue,
    apiClient,
  };
}

// Global error handler to catch all errors
self.addEventListener('error', (event) => {
  console.error('❌ Global error caught:', event.error);
  console.error('   Message:', event.message);
  console.error('   Filename:', event.filename);
  console.error('   Line:', event.lineno, 'Column:', event.colno);
});

self.addEventListener('unhandledrejection', (event) => {
  console.error('❌ Unhandled promise rejection:', event.reason);
  console.error('   Reason:', event.reason);
  if (event.reason instanceof Error) {
    console.error('   Stack:', event.reason.stack);
  }
});
