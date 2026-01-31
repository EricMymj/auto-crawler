// Background service worker - ES Module format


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
    const timestamp = (/* @__PURE__ */ new Date()).toISOString();
    const url = `/api/v1/scraping/tasks/pending${platformParam}`;
    console.log(`\u{1F50D} [API Client] Polling for tasks...`);
    console.log(`   \u2514\u2500 Timestamp: ${timestamp}`);
    console.log(`   \u2514\u2500 URL: ${this.config.baseURL}${url}`);
    console.log(`   \u2514\u2500 Platform: ${platformId || "all"}`);
    try {
      const response = await this.request(url);
      const tasks = response.tasks || [];
      console.log(`\u2705 [API Client] Poll successful`);
      console.log(`   \u2514\u2500 Tasks received: ${tasks.length}`);
      if (tasks.length > 0) {
        console.log(`   \u2514\u2500 Task IDs:`, tasks.map((t) => t.id));
        console.log(`   \u2514\u2500 Platforms:`, tasks.map((t) => t.platformId));
        console.log(`   \u2514\u2500 Actions:`, tasks.map((t) => t.action));
      }
      return tasks;
    } catch (error) {
      console.error(`\u274C [API Client] Poll failed:`, error);
      throw error;
    }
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
  constructor(apiClient2, taskExecutor, config = {}) {
    this.queue = /* @__PURE__ */ new Map();
    this.processing = /* @__PURE__ */ new Set();
    this.isRunning = false;
    this.apiClient = apiClient2;
    this.taskExecutor = taskExecutor;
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
      console.log("\u26A0\uFE0F  [Task Queue] Already running, skipping start");
      return;
    }
    this.isRunning = true;
    const timestamp = (/* @__PURE__ */ new Date()).toISOString();
    console.log("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
    console.log(`\u{1F504} [Task Queue] STARTING`);
    console.log(`   \u2514\u2500 Timestamp: ${timestamp}`);
    console.log(`   \u2514\u2500 Polling interval: ${this.config.pollingInterval}ms`);
    console.log(`   \u2514\u2500 Max concurrent: ${this.config.maxConcurrent}`);
    console.log(`   \u2514\u2500 Retry delay: ${this.config.retryDelay}ms`);
    console.log("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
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
      console.log("\u26A0\uFE0F  [Task Queue] Not running, skipping poll schedule");
      return;
    }
    const nextPollTime = new Date(Date.now() + this.config.pollingInterval);
    console.log(`\u23F0 [Task Queue] Next poll scheduled at: ${nextPollTime.toISOString()}`);
    this.pollTimer = setTimeout(() => {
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
    const timestamp = (/* @__PURE__ */ new Date()).toISOString();
    console.log(`\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501`);
    console.log(`\u{1F50D} [Task Queue] POLLING`);
    console.log(`   \u2514\u2500 Timestamp: ${timestamp}`);
    try {
      const processingCount = this.processing.size;
      const availableSlots = this.config.maxConcurrent - processingCount;
      console.log(`   \u2514\u2500 Processing: ${processingCount}/${this.config.maxConcurrent}`);
      console.log(`   \u2514\u2500 Available slots: ${availableSlots}`);
      if (processingCount >= this.config.maxConcurrent) {
        console.log(`\u23F3 [Task Queue] At max capacity, skipping poll`);
        return;
      }
      const tasks = await this.apiClient.pollTasks();
      if (tasks.length === 0) {
        console.log(`   \u2514\u2500 No new tasks found`);
        console.log(`   \u2514\u2500 Current queue size: ${this.queue.size}`);
        return;
      }
      console.log(`\u{1F4E5} [Task Queue] Received ${tasks.length} tasks from API`);
      let addedCount = 0;
      let skippedCount = 0;
      for (const task of tasks) {
        if (this.queue.has(task.id)) {
          console.log(`\u26A0\uFE0F  [Task Queue] Task ${task.id} already in queue, skipping`);
          skippedCount++;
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
        addedCount++;
        console.log(`\u2705 [Task Queue] Added task ${task.id.substring(0, 8)}... (${task.platformId} - ${task.action})`);
      }
      console.log(`   \u2514\u2500 Added: ${addedCount}, Skipped: ${skippedCount}`);
      console.log(`   \u2514\u2500 Total queue size: ${this.queue.size}`);
      await this.processQueue();
    } catch (error) {
      console.error(`\u274C [Task Queue] Error polling tasks:`, error);
      console.error(`   \u2514\u2500 Error message: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  /**
   * Process queued tasks
   */
  async processQueue() {
    const pendingTasks = Array.from(this.queue.values()).filter(
      (t) => t.status === "pending"
    );
    console.log(`\u{1F527} [Task Queue] Processing queue...`);
    console.log(`   \u2514\u2500 Pending tasks: ${pendingTasks.length}`);
    if (pendingTasks.length === 0) {
      console.log(`   \u2514\u2500 No pending tasks to process`);
      return;
    }
    pendingTasks.sort(
      (a, b) => a.addedAt.getTime() - b.addedAt.getTime()
    );
    const availableSlots = this.config.maxConcurrent - this.processing.size;
    const toProcess = pendingTasks.slice(0, availableSlots);
    console.log(`   \u2514\u2500 Available slots: ${availableSlots}`);
    console.log(`   \u2514\u2500 Tasks to process: ${toProcess.length}`);
    for (const task of toProcess) {
      await this.processTask(task);
    }
  }
  /**
   * Process a single task
   * Calls the task executor callback to execute the task
   */
  async processTask(task) {
    const timestamp = (/* @__PURE__ */ new Date()).toISOString();
    console.log(`\u2699\uFE0F  [Task Queue] Processing task: ${task.id.substring(0, 8)}...`);
    console.log(`   \u2514\u2500 Timestamp: ${timestamp}`);
    console.log(`   \u2514\u2500 Platform: ${task.platformId}`);
    console.log(`   \u2514\u2500 Action: ${task.action}`);
    console.log(`   \u2514\u2500 Target:`, task.target);
    try {
      task.status = "processing";
      task.startedAt = /* @__PURE__ */ new Date();
      this.processing.add(task.id);
      console.log(`   \u2514\u2500 Status changed to: processing (local)`);
      console.log(`   \u2514\u2500 Notifying API server...`);
      await this.apiClient.startTask(task.id);
      console.log(`   \u2514\u2500 API notified, calling task executor...`);
      const result = await this.taskExecutor(task);
      console.log(`\u2705 [Task Queue] Task executed successfully`);
      console.log(`   \u2514\u2500 Result:`, result);
      await this.completeTask(task.id, result);
    } catch (error) {
      console.error(`\u274C [Task Queue] Error processing task ${task.id}:`, error);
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
var isInitialized = false;
var initPromise = null;
async function initialize() {
  if (initPromise) {
    console.log("\u23F3 [Background] Initialization already in progress, waiting...");
    return initPromise;
  }
  if (isInitialized && apiClient && taskQueue) {
    console.log("\u2705 [Background] Already initialized, skipping");
    return;
  }
  initPromise = (async () => {
    const timestamp = (/* @__PURE__ */ new Date()).toISOString();
    console.log("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
    console.log(`\u{1F680} [Background] INITIALIZING EXTENSION`);
    console.log(`   \u2514\u2500 Timestamp: ${timestamp}`);
    console.log("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
    try {
      if (taskQueue) {
        console.log("\u{1F6D1} [Background] Stopping existing task queue...");
        taskQueue.stop();
        taskQueue = null;
      }
      console.log(`\u{1F4C2} [Background] Loading configuration from storage...`);
      const config = await loadConfig();
      console.log(`\u2705 [Background] Configuration loaded:`);
      console.log(`   \u2514\u2500 API URL: ${config.apiURL || "http://localhost:4000"}`);
      console.log(`   \u2514\u2500 API Key: ${config.apiKey ? config.apiKey.substring(0, 10) + "..." : "NOT SET"}`);
      console.log(`   \u2514\u2500 Polling Interval: ${config.pollingInterval || 3e4}ms`);
      if (!config.apiKey) {
        throw new Error("API key not configured");
      }
      console.log(`\u{1F50C} [Background] Initializing API client...`);
      apiClient = new APIClient({
        baseURL: config.apiURL || "http://localhost:4000",
        apiKey: config.apiKey,
        pollingInterval: config.pollingInterval || 3e4,
        timeout: 3e4
      });
      console.log(`\u2705 [Background] API client initialized`);
      console.log(`\u{1F4CB} [Background] Initializing task queue...`);
      taskQueue = new TaskQueueManager(
        apiClient,
        executeTaskInContentScript,
        // Pass the executor function
        {
          maxConcurrent: 3,
          pollingInterval: config.pollingInterval || 3e4,
          retryDelay: 6e4
        }
      );
      console.log(`\u2705 [Background] Task queue initialized`);
      console.log(`\u25B6\uFE0F  [Background] Starting task queue...`);
      await taskQueue.start();
      console.log(`\u2705 [Background] Task queue started`);
      isInitialized = true;
      console.log("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
      console.log("\u{1F389} [Background] INITIALIZED SUCCESSFULLY");
      console.log(`   \u2514\u2500 API server: ${config.apiURL || "http://localhost:4000"}`);
      console.log(`   \u2514\u2500 API key: ${config.apiKey?.substring(0, 10)}...`);
      console.log("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
      showNotification("Extension Started", "Ready to scrape tasks!");
    } catch (error) {
      console.error("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
      console.error("\u274C [Background] INITIALIZATION FAILED");
      console.error(`   \u2514\u2500 Error: ${error instanceof Error ? error.message : String(error)}`);
      console.error("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
      if (error instanceof Error && error.message.includes("API key")) {
        showNotification(
          "Setup Required",
          "Please set your API key in the extension popup.",
          true
        );
      }
      throw error;
    } finally {
      initPromise = null;
    }
  })();
  return initPromise;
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
  const timestamp = (/* @__PURE__ */ new Date()).toISOString();
  console.log(`\u{1F4E8} [Background] Message received: ${message.type}`);
  console.log(`   \u2514\u2500 Timestamp: ${timestamp}`);
  console.log(`   \u2514\u2500 Sender tab: ${sender.tab?.id || "background"}`);
  console.log(`   \u2514\u2500 Message:`, message);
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
      saveConfig(message.config).then(async () => {
        isInitialized = false;
        try {
          await initialize();
          sendResponse({ success: true });
        } catch (error) {
          sendResponse({
            success: false,
            error: error instanceof Error ? error.message : String(error)
          });
        }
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
    default:
      sendResponse({ success: false, error: "Unknown message type" });
  }
  return false;
});
async function executeTaskInContentScript(task, _tabId) {
  const timestamp = (/* @__PURE__ */ new Date()).toISOString();
  console.log("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
  console.log(`\u{1F3AF} [Background] EXECUTING TASK`);
  console.log(`   \u2514\u2500 Task ID: ${task.id}`);
  console.log(`   \u2514\u2500 Timestamp: ${timestamp}`);
  console.log(`   \u2514\u2500 Platform: ${task.platformId}`);
  console.log(`   \u2514\u2500 Action: ${task.action}`);
  console.log(`   \u2514\u2500 Target:`, task.target);
  console.log("\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501\u2501");
  try {
    console.log(`\u{1F50D} [Background] Looking for tab on ${task.platformId}...`);
    const tab = await findOrCreateTabForTask(task);
    if (!tab || !tab.id) {
      throw new Error("No active tab found for platform");
    }
    console.log(`\u2705 [Background] Tab found/created:`);
    console.log(`   \u2514\u2500 Tab ID: ${tab.id}`);
    console.log(`   \u2514\u2500 URL: ${tab.url}`);
    console.log(`   \u2514\u2500 Status: ${tab.status}`);
    console.log(`\u23F3 [Background] Waiting for tab to be ready...`);
    await waitForTabReady(tab.id, task.platformId);
    console.log(`\u2705 [Background] Tab is ready`);
    console.log(`\u{1F4DC} [Background] Injecting platform script for ${task.platformId}...`);
    await injectPlatformScript(tab.id, task.platformId);
    console.log(`\u2705 [Background] Platform script injected`);
    console.log(`\u23F3 [Background] Waiting for scraper to register...`);
    await new Promise((resolve) => setTimeout(resolve, 100));
    console.log(`\u2705 [Background] Scraper ready`);
    const checkScraper = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: (platformId) => {
        return typeof window[`__${platformId}_scraper__`] !== "undefined";
      },
      args: [task.platformId]
    });
    if (!checkScraper?.[0]?.result) {
      throw new Error(`Platform scraper not loaded for: ${task.platformId}. Try reloading the page.`);
    }
    console.log(`\u2705 [Background] Platform scraper verified`);
    console.log(`\u{1F527} [Background] Executing scrape function...`);
    const results = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: scrapePage,
      args: [task]
    });
    console.log(`\u2705 [Background] Scrape executed, results:`, results?.length);
    const result = results?.[0]?.result;
    if (result) {
      console.log(`\u{1F4CA} [Background] Scraping result:`);
      console.log(`   \u2514\u2500 Success: ${result.success}`);
      console.log(`   \u2514\u2500 Items: ${result.data?.items?.length || 0}`);
      if (result.data?.items?.length > 0) {
        console.log(`   \u2514\u2500 First item:`, result.data.items[0]);
      }
    } else {
      console.warn(`\u26A0\uFE0F  [Background] No result returned from scraping`);
    }
    return result;
  } catch (error) {
    console.error(`\u274C [Background] Error executing task ${task.id}:`, error);
    console.error(`   \u2514\u2500 Error message: ${error instanceof Error ? error.message : String(error)}`);
    console.error(`   \u2514\u2500 Stack: ${error instanceof Error ? error.stack : "N/A"}`);
    throw error;
  }
}
async function injectPlatformScript(tabId, platformId) {
  console.log(`\u{1F4DC} [Background] Loading platform script...`);
  console.log(`   \u2514\u2500 Platform: ${platformId}`);
  console.log(`   \u2514\u2500 Tab ID: ${tabId}`);
  const scriptFiles = {
    hot100ai: "dist/content/hot100ai/scrape.js",
    producthunt: "dist/content/producthunt/scrape.js",
    tiktok: "dist/content/tiktok/scrape.js",
    "tiktok-explore": "dist/content/tiktok/explore.js",
    "tiktok-explore-integrated": "dist/content/tiktok/explore-integrated.js"
  };
  const scriptFile = scriptFiles[platformId];
  if (!scriptFile) {
    console.warn(`\u26A0\uFE0F  [Background] No script file defined for platform: ${platformId}`);
    return;
  }
  console.log(`   \u2514\u2500 Script file: ${scriptFile}`);
  try {
    await chrome.scripting.executeScript({
      target: { tabId },
      files: [scriptFile]
    });
    console.log(`\u2705 [Background] Platform script injected successfully`);
  } catch (error) {
    console.error(`\u274C [Background] Failed to inject platform script:`);
    console.error(`   \u2514\u2500 Error: ${error instanceof Error ? error.message : String(error)}`);
    throw error;
  }
}
async function waitForTabReady(tabId, platformId) {
  const startTime = Date.now();
  const platformTimeouts = {
    tiktok: 3e4,
    // TikTok can be slow with lazy loading
    "tiktok-explore": 3e4,
    // TikTok explore page similar to regular profiles
    "tiktok-explore-integrated": 3e5,
    // Integrated scraper takes longer (5 min for 10 profiles)
    producthunt: 15e3,
    // Product Hunt has lots of content
    hot100ai: 1e4,
    // Hot100.ai is relatively fast
    default: 2e4
    // Default 20 seconds
  };
  const timeout = platformId ? platformTimeouts[platformId] || platformTimeouts.default : platformTimeouts.default;
  const checkInterval = 200;
  console.log(`\u23F3 [Background] Waiting for tab ${tabId} to load...`);
  console.log(`   \u2514\u2500 Platform: ${platformId || "unknown"}`);
  console.log(`   \u2514\u2500 Timeout: ${timeout}ms`);
  while (Date.now() - startTime < timeout) {
    try {
      const tab = await chrome.tabs.get(tabId);
      if (!tab) {
        throw new Error(`Tab ${tabId} was closed`);
      }
      if (tab.status === "complete") {
        const elapsed3 = Date.now() - startTime;
        console.log(`\u2705 [Background] Tab ${tabId} is ready (waited ${elapsed3}ms)`);
        return;
      }
      const elapsed2 = Date.now() - startTime;
      if (elapsed2 > 0 && elapsed2 % 5e3 < 200) {
        console.log(`\u23F3 [Background] Still waiting for tab ${tabId}... (${elapsed2}/${timeout}ms)`);
      }
    } catch (error) {
      throw new Error(`Tab ${tabId} error: ${error instanceof Error ? error.message : String(error)}`);
    }
    await new Promise((resolve) => setTimeout(resolve, checkInterval));
  }
  const elapsed = Date.now() - startTime;
  throw new Error(`Tab ${tabId} did not load within ${timeout}ms (waited ${elapsed}ms). The page might be slow or blocked by anti-bot measures. Try navigating manually first.`);
}
async function findOrCreateTabForTask(task) {
  console.log(`\u{1F50E} [Background] Finding or creating tab for task...`);
  console.log(`   \u2514\u2500 Platform: ${task.platformId}`);
  const targetURL = task.target?.url;
  if (!targetURL) {
    throw new Error(`Task has no target URL: ${JSON.stringify(task.target)}`);
  }
  console.log(`   \u2514\u2500 Target URL: ${targetURL}`);
  const tabs = await chrome.tabs.query({});
  console.log(`   \u2514\u2500 Total tabs open: ${tabs.length}`);
  const exactMatchTab = tabs.find((tab) => tab.url === targetURL);
  if (exactMatchTab) {
    console.log(`\u2705 [Background] Found tab with exact URL match:`);
    console.log(`   \u2514\u2500 Tab ID: ${exactMatchTab.id}`);
    console.log(`   \u2514\u2500 URL: ${exactMatchTab.url}`);
    console.log(`   \u2514\u2500 Status: ${exactMatchTab.status}`);
    return exactMatchTab;
  }
  const platformURLs = {
    hot100ai: "https://www.hot100.ai",
    producthunt: "https://www.producthunt.com",
    twitter: "https://twitter.com",
    linkedin: "https://www.linkedin.com",
    tiktok: "https://www.tiktok.com",
    "tiktok-explore": "https://www.tiktok.com/explore",
    "tiktok-explore-integrated": "https://www.tiktok.com/explore"
  };
  const platformBaseURL = platformURLs[task.platformId];
  const platformTabs = tabs.filter((tab) => tab.url && tab.url.includes(platformBaseURL));
  if (platformTabs.length > 0) {
    const readyTab = platformTabs.find((tab) => tab.status === "complete");
    const tabToReuse = readyTab || platformTabs[0];
    console.log(`\u{1F504} [Background] Reusing existing platform tab:`);
    console.log(`   \u2514\u2500 Tab ID: ${tabToReuse.id}`);
    console.log(`   \u2514\u2500 Current URL: ${tabToReuse.url}`);
    console.log(`   \u2514\u2500 Navigating to: ${targetURL}`);
    await chrome.tabs.update(tabToReuse.id, {
      url: targetURL,
      active: false
      // Keep in background
    });
    console.log(`\u2705 [Background] Tab navigation initiated`);
    return tabToReuse;
  }
  console.log(`\u2795 [Background] No existing tab found, creating new tab...`);
  const newTab = await chrome.tabs.create({
    url: targetURL,
    active: false
    // Keep in background to avoid disturbing user
  });
  console.log(`\u2705 [Background] New tab created:`);
  console.log(`   \u2514\u2500 Tab ID: ${newTab.id}`);
  if (newTab.url) {
    console.log(`   \u2514\u2500 URL: ${newTab.url}`);
  } else {
    console.log(`   \u2514\u2500 URL: Loading... (will be available after page loads)`);
  }
  return newTab;
}
function scrapePage(task) {
  console.log("\u{1F50D} Scraping page for task:", task);
  const platformScraper = window[`__${task.platformId}_scraper__`];
  if (!platformScraper) {
    throw new Error(`Platform scraper not loaded for: ${task.platformId}`);
  }
  return platformScraper.scrape(task);
}
chrome.runtime.onInstalled.addListener(async (details) => {
  console.log("\u{1F4E6} Extension installed/updated");
  console.log(`   \u2514\u2500 Reason: ${details.reason}`);
  if (details.reason === "install") {
    await initialize();
  } else if (details.reason === "update") {
    console.log("\u{1F504} Extension updated, reinitializing...");
    await initialize();
  }
});
chrome.runtime.onStartup.addListener(async () => {
  console.log("\u{1F504} Extension started (browser restart)");
  await initialize();
});
chrome.runtime.onSuspendCanceled?.addListener(() => {
  console.log("\u{1F504} [Background] Service worker resumed from suspension");
});
chrome.runtime.onSuspend?.addListener(() => {
  console.log("\u23F8\uFE0F [Background] Service worker suspending");
  if (taskQueue) {
    taskQueue.stop();
  }
});
chrome.alarms.onAlarm.addListener((alarm) => {
  console.log("\u23F0 Alarm triggered:", alarm.name);
  if (alarm.name === "poll-tasks") {
  }
});
chrome.notifications.onClicked.addListener((notificationId) => {
  console.log("\u{1F514} Notification clicked:", notificationId);
  try {
    chrome.action.openPopup();
  } catch (error) {
    console.warn("\u26A0\uFE0F  Could not open popup:", error);
  }
});
if (typeof globalThis !== "undefined") {
  globalThis.extensionAPI = {
    initialize,
    taskQueue,
    apiClient
  };
}
self.addEventListener("error", (event) => {
  console.error("\u274C Global error caught:", event.error);
  console.error("   Message:", event.message);
  console.error("   Filename:", event.filename);
  console.error("   Line:", event.lineno, "Column:", event.colno);
});
self.addEventListener("unhandledrejection", (event) => {
  console.error("\u274C Unhandled promise rejection:", event.reason);
  console.error("   Reason:", event.reason);
  if (event.reason instanceof Error) {
    console.error("   Stack:", event.reason.stack);
  }
});
//# sourceMappingURL=background.js.map
