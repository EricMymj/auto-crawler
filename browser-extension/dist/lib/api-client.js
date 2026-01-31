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
})();
//# sourceMappingURL=api-client.js.map
