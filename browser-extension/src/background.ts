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

/**
 * Initialize extension on installation or startup
 */
async function initialize() {
  console.log('🚀 Initializing extension...');

  try {
    // Load configuration from storage
    const config = await loadConfig();

    // Initialize API client
    apiClient = new APIClient({
      baseURL: config.apiURL || 'http://localhost:4000',
      apiKey: config.apiKey!,
      pollingInterval: config.pollingInterval || 30000,
      timeout: 30000,
    });

    // Initialize task queue
    taskQueue = new TaskQueueManager(apiClient, {
      maxConcurrent: 3,
      pollingInterval: config.pollingInterval || 30000,
      retryDelay: 60000,
    });

    // Start polling for tasks
    await taskQueue.start();

    console.log('✅ Extension initialized successfully');
    console.log(`📡 API server: ${config.apiURL || 'http://localhost:4000'}`);
    console.log(`🔑 API key: ${config.apiKey?.substring(0, 10)}...`);

    // Show notification
    showNotification('Extension Started', 'Ready to scrape tasks!');
  } catch (error) {
    console.error('❌ Initialization failed:', error);

    if (error instanceof Error && error.message.includes('API key')) {
      showNotification(
        'Setup Required',
        'Please set your API key in the extension popup.',
        true
      );
    }
  }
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
    iconUrl: chrome.runtime.getURL('icon128.png'),
    title: title,
    message: message,
    requireInteraction: requiresAction,
  });
}

/**
 * Handle message from content scripts or popup
 */
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  console.log('📨 Received message:', message.type);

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
        .then(() => {
          // Restart with new config
          if (taskQueue) {
            taskQueue.stop();
          }
          if (apiClient) {
            apiClient.updateConfig(message.config);
          }
          initialize(); // Re-initialize with new config
          sendResponse({ success: true });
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

    case 'EXECUTE_TASK':
      // Execute a scraping task in content script
      // This is triggered by the task queue
      executeTaskInContentScript(message.task, sender.tab?.id)
        .then((result) => {
          sendResponse({ success: true, result });
        })
        .catch((error) => {
          sendResponse({ success: false, error: error.message });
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
  console.log(`🎯 Executing task ${task.id} in content script`);

  try {
    // Find the active tab for the platform
    const tab = await findOrCreateTabForTask(task);

    if (!tab || !tab.id) {
      throw new Error('No active tab found for platform');
    }

    // Inject scraping logic
    const result = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrapePage,
      args: [task],
    });

    // Return the scraping result
    return result?.[0]?.result;
  } catch (error) {
    console.error('❌ Error executing task:', error);
    throw error;
  }
}

/**
 * Find or create a tab for the task
 */
async function findOrCreateTabForTask(task: any): Promise<chrome.tabs.Tab | undefined> {
  // Get all tabs
  const tabs = await chrome.tabs.query({});

  // Look for a tab on the target platform
  const platformURLs: Record<string, string> = {
    hot100ai: 'https://www.hot100.ai',
    producthunt: 'https://www.producthunt.com',
    twitter: 'https://twitter.com',
    linkedin: 'https://www.linkedin.com',
  };

  const targetURL = platformURLs[task.platformId];

  if (!targetURL) {
    throw new Error(`Unknown platform: ${task.platformId}`);
  }

  // Look for existing tab
  const existingTab = tabs.find((tab) => tab.url && tab.url.includes(targetURL));

  if (existingTab) {
    return existingTab;
  }

  // Create new tab
  return chrome.tabs.create({ url: targetURL, active: false });
}

/**
 * Scraping function to be injected into content script
 * This function runs in the context of the web page
 */
function scrapePage(task: any): any {
  console.log('🔍 Scraping page for task:', task);

  // Platform-specific scraping logic
  switch (task.platformId) {
    case 'hot100ai':
      return scrapeHot100AI(task);
    case 'producthunt':
      return scrapeProductHunt(task);
    case 'twitter':
      return scrapeTwitter(task);
    case 'linkedin':
      return scrapeLinkedIn(task);
    default:
      throw new Error(`Unsupported platform: ${task.platformId}`);
  }
}

/**
 * Scrape Hot100.ai
 */
function scrapeHot100AI(_task: any): any {
  console.log('Scraping Hot100.ai...');

  // Example implementation - actual scraping logic will be platform-specific
  const items: any[] = [];

  // Scrape item list from DOM
  const itemElements = document.querySelectorAll('[data-item], .item, .listing');

  for (let i = 0; i < Math.min(itemElements.length, 20); i++) {
    const el = itemElements[i];

    const titleEl = el.querySelector('.title, h2, h3');
    const descEl = el.querySelector('.description, p');
    const linkEl = el.querySelector('a');
    const imgEl = el.querySelector('img');

    if (titleEl || linkEl) {
      items.push({
        id: `hot100ai-${i}`,
        title: titleEl?.textContent?.trim() || linkEl?.textContent?.trim() || '',
        description: descEl?.textContent?.trim() || '',
        url: (linkEl as HTMLAnchorElement)?.href || (el.querySelector('a') as HTMLAnchorElement)?.href || window.location.href,
        thumbnail: imgEl?.src || '',
        metadata: {
          platform: 'hot100ai',
          scrapedAt: new Date().toISOString(),
        },
      });
    }
  }

  return {
    items,
    pageInfo: {
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
    },
  };
}

/**
 * Scrape Product Hunt
 */
function scrapeProductHunt(_task: any): any {
  console.log('Scraping Product Hunt...');

  const items: any[] = [];

  // Product Hunt specific selectors
  const itemElements = document.querySelectorAll('[data-test="post-item"], .styles_item__')

  for (let i = 0; i < Math.min(itemElements.length, 20); i++) {
    const el = itemElements[i];

    const titleEl = el.querySelector('[data-test="post-name"], h2, h3');
    const taglineEl = el.querySelector('[data-test="post-tagline"], p');
    const linkEl = el.querySelector('a');

    if (titleEl || linkEl) {
      items.push({
        id: `ph-${i}`,
        title: titleEl?.textContent?.trim() || '',
        description: taglineEl?.textContent?.trim() || '',
        url: linkEl?.href || '',
        thumbnail: '',
        metadata: {
          platform: 'producthunt',
          scrapedAt: new Date().toISOString(),
        },
      });
    }
  }

  return {
    items,
    pageInfo: {
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
    },
  };
}

/**
 * Scrape Twitter/X
 */
function scrapeTwitter(_task: any): any {
  console.log('Scraping Twitter...');

  // Twitter scraping logic
  const tweets: any[] = [];

  const tweetElements = document.querySelectorAll('[data-testid="tweet"]');

  for (let i = 0; i < Math.min(tweetElements.length, 20); i++) {
    const el = tweetElements[i];

    const textEl = el.querySelector('[data-testid="tweetText"]');
    const authorEl = el.querySelector('[data-testid="User-Name"]');
    const linkEl = el.querySelector('a[href*="/status/"]');

    if (textEl) {
      tweets.push({
        id: `tweet-${i}`,
        title: authorEl?.textContent?.trim() || '',
        description: textEl.textContent?.trim() || '',
        url: (linkEl as HTMLAnchorElement)?.href || '',
        thumbnail: '',
        metadata: {
          platform: 'twitter',
          scrapedAt: new Date().toISOString(),
        },
      });
    }
  }

  return {
    items: tweets,
    pageInfo: {
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
    },
  };
}

/**
 * Scrape LinkedIn
 */
function scrapeLinkedIn(_task: any): any {
  console.log('Scraping LinkedIn...');

  const items: any[] = [];

  // LinkedIn specific scraping
  // Placeholder implementation
  return {
    items,
    pageInfo: {
      currentPage: 1,
      totalPages: 1,
      hasNextPage: false,
    },
  };
}

/**
 * Handle extension installation
 */
chrome.runtime.onInstalled.addListener(async () => {
  console.log('📦 Extension installed');

  // Initialize
  await initialize();

  // Open welcome page or setup
  chrome.tabs.create({
    url: chrome.runtime.getURL('popup.html'),
    active: true,
  });
});

/**
 * Handle extension startup
 */
chrome.runtime.onStartup.addListener(async () => {
  console.log('🔄 Extension started');

  await initialize();
});

/**
 * Handle browser startup
 */
// Note: chrome.runtime.onStartup is preferred, but we'll also initialize on load
initialize().catch(console.error);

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
  chrome.action.openPopup();
});

// Export for testing
if (typeof globalThis !== 'undefined') {
  (globalThis as any).extensionAPI = {
    initialize,
    taskQueue,
    apiClient,
  };
}
