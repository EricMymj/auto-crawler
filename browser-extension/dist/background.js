"use strict";
(() => {
  // src/lib/api-client.ts
  var APIClient = class _APIClient {
    constructor(config) {
      this.config = config;
    }
    /**
     * Get stored API key from chrome.storage
     */
    static async fromStorage() {
      return new Promise((resolve, reject) => {
        chrome.storage.local.get(["apiURL", "apiKey"], (result) => {
          const apiURL = result.apiURL || "http://localhost:4000";
          const apiKey = result.apiKey;
          if (!apiKey) {
            reject(new Error("API key not found. Please set it in extension popup."));
            return;
          }
          resolve(new _APIClient({
            baseURL: apiURL,
            apiKey,
            pollingInterval: 3e4,
            // 30 seconds
            timeout: 3e4
          }));
        });
      });
    }
    /**
     * Make API request with authentication
     */
    async request(endpoint, options = {}) {
      const url = `${this.config.baseURL}${endpoint}`;
      const headers = {
        "Content-Type": "application/json",
        "X-API-Key": this.config.apiKey
      };
      const response = await fetch(url, {
        ...options,
        headers
      });
      if (!response.ok) {
        const error = await response.json().catch(() => ({ error: "Unknown error" }));
        throw new Error(error.error || error.message || `HTTP ${response.status}`);
      }
      return response.json();
    }
    /**
     * Poll for pending tasks
     */
    async pollTasks(platformId) {
      const platformParam = platformId ? `?platformId=${platformId}` : "";
      const response = await this.request(
        `/api/v1/scraping/tasks/pending${platformParam}`
      );
      return response.tasks || [];
    }
    /**
     * Get task status
     */
    async getTask(taskId) {
      const response = await this.request(
        `/api/v1/scraping/tasks/${taskId}`
      );
      if (!response.task) {
        throw new Error(`Task ${taskId} not found`);
      }
      return {
        task: response.task,
        result: response.result
      };
    }
    /**
     * Start processing a task
     */
    async startTask(taskId) {
      const response = await this.request(
        `/api/v1/scraping/tasks/${taskId}/start`,
        { method: "POST" }
      );
      return response.task;
    }
    /**
     * Submit scraping result
     */
    async submitResult(taskId, result) {
      await this.request(
        `/api/v1/scraping/tasks/${taskId}/result`,
        {
          method: "POST",
          body: JSON.stringify(result)
        }
      );
    }
    /**
     * Report task failure
     */
    async reportFailure(taskId, error) {
      await this.submitResult(taskId, {
        taskId,
        platformId: "unknown",
        success: false,
        data: {},
        errors: [
          {
            code: "SCRAPER_ERROR",
            message: error
          }
        ],
        timestamp: (/* @__PURE__ */ new Date()).toISOString(),
        executionTime: 0
      });
    }
    /**
     * Get available platforms
     */
    async getPlatforms() {
      const response = await this.request(
        "/api/v1/scraping/platforms"
      );
      return response.platforms || [];
    }
    /**
     * Get statistics
     */
    async getStats() {
      const response = await this.request(
        "/api/v1/scraping/stats"
      );
      return {
        queue: response.queue || {},
        adapters: response.adapters || []
      };
    }
    /**
     * Update configuration
     */
    updateConfig(config) {
      this.config = { ...this.config, ...config };
    }
    /**
     * Get current configuration
     */
    getConfig() {
      return { ...this.config };
    }
  };

  // src/lib/task-queue.ts
  var TaskQueueManager = class {
    constructor(apiClient2, config = {}) {
      this.queue = /* @__PURE__ */ new Map();
      this.processing = /* @__PURE__ */ new Set();
      this.isRunning = false;
      this.apiClient = apiClient2;
      this.config = {
        maxConcurrent: config.maxConcurrent || 3,
        pollingInterval: config.pollingInterval || 3e4,
        // 30 seconds
        retryDelay: config.retryDelay || 6e4
        // 1 minute
      };
    }
    /**
     * Start polling for tasks
     */
    async start() {
      if (this.isRunning) {
        console.log("Task queue is already running");
        return;
      }
      this.isRunning = true;
      console.log("\u{1F504} Task queue started");
      await this.poll();
      this.schedulePoll();
    }
    /**
     * Stop polling for tasks
     */
    stop() {
      if (!this.isRunning) {
        return;
      }
      this.isRunning = false;
      if (this.pollTimer) {
        clearTimeout(this.pollTimer);
        this.pollTimer = void 0;
      }
      console.log("\u23F8\uFE0F Task queue stopped");
    }
    /**
     * Schedule next poll
     */
    schedulePoll() {
      if (!this.isRunning) {
        return;
      }
      this.pollTimer = window.setTimeout(() => {
        this.poll().finally(() => {
          if (this.isRunning) {
            this.schedulePoll();
          }
        });
      }, this.config.pollingInterval);
    }
    /**
     * Poll for new tasks
     */
    async poll() {
      try {
        if (this.processing.size >= this.config.maxConcurrent) {
          console.log("\u23F3 At max capacity, skipping poll");
          return;
        }
        const tasks = await this.apiClient.pollTasks();
        if (tasks.length === 0) {
          return;
        }
        console.log(`\u{1F4E5} Received ${tasks.length} tasks from API`);
        for (const task of tasks) {
          if (this.queue.has(task.id)) {
            continue;
          }
          this.queue.set(task.id, {
            id: task.id,
            platformId: task.platformId,
            action: task.action,
            target: task.target,
            status: "pending",
            retryCount: 0,
            maxRetries: task.context?.maxRetries || 3,
            addedAt: new Date(task.createdAt)
          });
          console.log(`\u2705 Added task ${task.id} to queue`);
        }
        await this.processQueue();
      } catch (error) {
        console.error("\u274C Error polling tasks:", error);
      }
    }
    /**
     * Process queued tasks
     */
    async processQueue() {
      const pendingTasks = Array.from(this.queue.values()).filter(
        (t) => t.status === "pending"
      );
      pendingTasks.sort(
        (a, b) => a.addedAt.getTime() - b.addedAt.getTime()
      );
      const availableSlots = this.config.maxConcurrent - this.processing.size;
      for (const task of pendingTasks.slice(0, availableSlots)) {
        await this.processTask(task);
      }
    }
    /**
     * Process a single task
     * This is a placeholder - actual implementation will be in background.ts
     */
    async processTask(task) {
      try {
        task.status = "processing";
        task.startedAt = /* @__PURE__ */ new Date();
        this.processing.add(task.id);
        console.log(`\u2699\uFE0F Processing task ${task.id} for ${task.platformId}`);
        chrome.runtime.sendMessage({
          type: "EXECUTE_TASK",
          task
        });
      } catch (error) {
        console.error(`\u274C Error processing task ${task.id}:`, error);
        await this.handleTaskFailure(task.id, error);
      }
    }
    /**
     * Mark task as completed
     */
    async completeTask(taskId, result) {
      const task = this.queue.get(taskId);
      if (!task) {
        console.warn(`Task ${taskId} not found in queue`);
        return;
      }
      try {
        await this.apiClient.submitResult(taskId, {
          taskId,
          platformId: task.platformId,
          success: true,
          data: result,
          timestamp: (/* @__PURE__ */ new Date()).toISOString(),
          executionTime: task.startedAt ? Date.now() - task.startedAt.getTime() : 0
        });
        task.status = "completed";
        this.queue.delete(taskId);
        this.processing.delete(taskId);
        console.log(`\u2705 Task ${taskId} completed`);
      } catch (error) {
        console.error(`\u274C Error completing task ${taskId}:`, error);
        await this.handleTaskFailure(taskId, error);
      }
    }
    /**
     * Handle task failure
     */
    async handleTaskFailure(taskId, error) {
      const task = this.queue.get(taskId);
      if (!task) {
        return;
      }
      task.retryCount++;
      task.lastError = error instanceof Error ? error.message : String(error);
      if (task.retryCount < task.maxRetries) {
        task.status = "pending";
        this.processing.delete(taskId);
        const retryDelay = this.config.retryDelay * Math.pow(2, task.retryCount);
        console.log(
          `\u{1F504} Retrying task ${taskId} in ${retryDelay}ms (attempt ${task.retryCount}/${task.maxRetries})`
        );
        setTimeout(() => {
          this.processTask(task);
        }, retryDelay);
      } else {
        task.status = "failed";
        this.queue.delete(taskId);
        this.processing.delete(taskId);
        await this.apiClient.reportFailure(taskId, task.lastError || "Unknown error");
        console.error(`\u274C Task ${taskId} failed after ${task.retryCount} attempts`);
      }
    }
    /**
     * Get queue status
     */
    getStatus() {
      const tasks = Array.from(this.queue.values());
      return {
        total: tasks.length,
        pending: tasks.filter((t) => t.status === "pending").length,
        processing: this.processing.size,
        completed: tasks.filter((t) => t.status === "completed").length,
        failed: tasks.filter((t) => t.status === "failed").length,
        isRunning: this.isRunning
      };
    }
    /**
     * Clear completed tasks
     */
    clearCompleted() {
      let cleared = 0;
      for (const [taskId, task] of this.queue.entries()) {
        if (task.status === "completed" || task.status === "failed") {
          this.queue.delete(taskId);
          cleared++;
        }
      }
      if (cleared > 0) {
        console.log(`\u{1F9F9} Cleared ${cleared} tasks from queue`);
      }
      return cleared;
    }
    /**
     * Get all tasks (for debugging)
     */
    getAllTasks() {
      return Array.from(this.queue.values());
    }
    /**
     * Update configuration
     */
    updateConfig(config) {
      this.config = { ...this.config, ...config };
    }
  };

  // src/background.ts
  var apiClient = null;
  var taskQueue = null;
  async function initialize() {
    console.log("\u{1F680} Initializing extension...");
    try {
      const config = await loadConfig();
      apiClient = new APIClient({
        baseURL: config.apiURL || "http://localhost:4000",
        apiKey: config.apiKey,
        pollingInterval: config.pollingInterval || 3e4,
        timeout: 3e4
      });
      taskQueue = new TaskQueueManager(apiClient, {
        maxConcurrent: 3,
        pollingInterval: config.pollingInterval || 3e4,
        retryDelay: 6e4
      });
      await taskQueue.start();
      console.log("\u2705 Extension initialized successfully");
      console.log(`\u{1F4E1} API server: ${config.apiURL || "http://localhost:4000"}`);
      console.log(`\u{1F511} API key: ${config.apiKey?.substring(0, 10)}...`);
      showNotification("Extension Started", "Ready to scrape tasks!");
    } catch (error) {
      console.error("\u274C Initialization failed:", error);
      if (error instanceof Error && error.message.includes("API key")) {
        showNotification(
          "Setup Required",
          "Please set your API key in the extension popup.",
          true
        );
      }
    }
  }
  async function loadConfig() {
    return new Promise((resolve) => {
      chrome.storage.local.get(
        ["apiURL", "apiKey", "pollingInterval"],
        (result) => {
          resolve(result);
        }
      );
    });
  }
  async function saveConfig(config) {
    return new Promise((resolve) => {
      chrome.storage.local.set(config, () => {
        console.log("\u2705 Configuration saved");
        resolve();
      });
    });
  }
  function showNotification(title, message, requiresAction = false) {
    chrome.notifications.create({
      type: "basic",
      iconUrl: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      // Simple 1x1 transparent PNG
      title,
      message,
      requireInteraction: requiresAction
    });
  }
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    console.log("\u{1F4E8} Received message:", message.type);
    switch (message.type) {
      case "GET_STATUS":
        if (taskQueue) {
          const status = taskQueue.getStatus();
          sendResponse({ success: true, status });
        } else {
          sendResponse({ success: false, error: "Not initialized" });
        }
        break;
      case "START_POLLING":
        if (taskQueue) {
          taskQueue.start();
          sendResponse({ success: true });
        } else {
          sendResponse({ success: false, error: "Not initialized" });
        }
        break;
      case "STOP_POLLING":
        if (taskQueue) {
          taskQueue.stop();
          sendResponse({ success: true });
        } else {
          sendResponse({ success: false, error: "Not initialized" });
        }
        break;
      case "CLEAR_TASKS":
        if (taskQueue) {
          const cleared = taskQueue.clearCompleted();
          sendResponse({ success: true, cleared });
        } else {
          sendResponse({ success: false, error: "Not initialized" });
        }
        break;
      case "TASK_COMPLETED":
        if (taskQueue && message.taskId && message.result) {
          taskQueue.completeTask(message.taskId, message.result).then(() => {
            sendResponse({ success: true });
          }).catch((error) => {
            sendResponse({ success: false, error: error.message });
          });
          return true;
        }
        sendResponse({ success: false, error: "Invalid message" });
        break;
      case "TASK_FAILED":
        if (taskQueue && message.taskId && message.error) {
          sendResponse({ success: true });
        } else {
          sendResponse({ success: false, error: "Invalid message" });
        }
        break;
      case "GET_PLATFORMS":
        if (apiClient) {
          apiClient.getPlatforms().then((platforms) => {
            sendResponse({ success: true, platforms });
          }).catch((error) => {
            sendResponse({ success: false, error: error.message });
          });
          return true;
        }
        sendResponse({ success: false, error: "Not initialized" });
        break;
      case "GET_STATS":
        if (apiClient) {
          apiClient.getStats().then((stats) => {
            sendResponse({ success: true, stats });
          }).catch((error) => {
            sendResponse({ success: false, error: error.message });
          });
          return true;
        }
        sendResponse({ success: false, error: "Not initialized" });
        break;
      case "UPDATE_CONFIG":
        saveConfig(message.config).then(() => {
          if (taskQueue) {
            taskQueue.stop();
          }
          if (apiClient) {
            apiClient.updateConfig(message.config);
          }
          initialize();
          sendResponse({ success: true });
        }).catch((error) => {
          sendResponse({ success: false, error: error.message });
        });
        return true;
        break;
      case "GET_CONFIG":
        loadConfig().then((config) => {
          sendResponse({ success: true, config });
        });
        return true;
        break;
      case "EXECUTE_TASK":
        executeTaskInContentScript(message.task, sender.tab?.id).then((result) => {
          sendResponse({ success: true, result });
        }).catch((error) => {
          sendResponse({ success: false, error: error.message });
        });
        return true;
        break;
      default:
        sendResponse({ success: false, error: "Unknown message type" });
    }
    return false;
  });
  async function executeTaskInContentScript(task, _tabId) {
    console.log(`\u{1F3AF} Executing task ${task.id} in content script`);
    try {
      const tab = await findOrCreateTabForTask(task);
      if (!tab || !tab.id) {
        throw new Error("No active tab found for platform");
      }
      await waitForTabReady(tab.id);
      await injectPlatformScript(tab.id, task.platformId);
      const result = await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        func: scrapePage,
        args: [task]
      });
      return result?.[0]?.result;
    } catch (error) {
      console.error("\u274C Error executing task:", error);
      throw error;
    }
  }
  async function injectPlatformScript(tabId, platformId) {
    console.log(`\u{1F4DC} Loading platform script for: ${platformId}`);
    const scriptFiles = {
      hot100ai: "content/hot100ai/scrape.js",
      producthunt: "content/producthunt/scrape.js",
      tiktok: "content/tiktok/scrape.js"
    };
    const scriptFile = scriptFiles[platformId];
    if (!scriptFile) {
      console.warn(`\u26A0\uFE0F No script file defined for platform: ${platformId}`);
      return;
    }
    try {
      await chrome.scripting.executeScript({
        target: { tabId },
        files: [scriptFile]
      });
      console.log(`\u2705 Platform script injected: ${scriptFile}`);
    } catch (error) {
      console.error(`\u274C Failed to inject platform script: ${error}`);
      throw error;
    }
  }
  async function waitForTabReady(tabId, timeout = 1e4) {
    const startTime = Date.now();
    while (Date.now() - startTime < timeout) {
      const tab = await chrome.tabs.get(tabId);
      if (tab.status === "complete") {
        console.log(`\u2705 Tab ${tabId} is ready`);
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    throw new Error(`Tab ${tabId} did not load within ${timeout}ms`);
  }
  async function findOrCreateTabForTask(task) {
    const tabs = await chrome.tabs.query({});
    const platformURLs = {
      hot100ai: "https://www.hot100.ai",
      producthunt: "https://www.producthunt.com",
      twitter: "https://twitter.com",
      linkedin: "https://www.linkedin.com",
      tiktok: "https://www.tiktok.com"
    };
    const targetURL = platformURLs[task.platformId];
    if (!targetURL) {
      throw new Error(`Unknown platform: ${task.platformId}`);
    }
    const existingTab = tabs.find((tab) => tab.url && tab.url.includes(targetURL));
    if (existingTab) {
      return existingTab;
    }
    return chrome.tabs.create({ url: targetURL, active: false });
  }
  function scrapePage(task) {
    console.log("\u{1F50D} Scraping page for task:", task);
    const platformScraper = window[`__${task.platformId}_scraper__`];
    if (!platformScraper) {
      throw new Error(`Platform scraper not loaded for: ${task.platformId}`);
    }
    return platformScraper.scrape(task);
  }
  chrome.runtime.onInstalled.addListener(async () => {
    console.log("\u{1F4E6} Extension installed");
    await initialize();
    chrome.tabs.create({
      url: chrome.runtime.getURL("popup.html"),
      active: true
    });
  });
  chrome.runtime.onStartup.addListener(async () => {
    console.log("\u{1F504} Extension started");
    await initialize();
  });
  initialize().catch(console.error);
  chrome.alarms.onAlarm.addListener((alarm) => {
    console.log("\u23F0 Alarm triggered:", alarm.name);
    if (alarm.name === "poll-tasks") {
    }
  });
  chrome.notifications.onClicked.addListener((notificationId) => {
    console.log("\u{1F514} Notification clicked:", notificationId);
    chrome.action.openPopup();
  });
  if (typeof globalThis !== "undefined") {
    globalThis.extensionAPI = {
      initialize,
      taskQueue,
      apiClient
    };
  }
})();
//# sourceMappingURL=background.js.map
