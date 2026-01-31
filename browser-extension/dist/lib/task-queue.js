"use strict";
(() => {
  // src/lib/task-queue.ts
  var TaskQueueManager = class {
    constructor(apiClient, taskExecutor, config = {}) {
      this.queue = /* @__PURE__ */ new Map();
      this.processing = /* @__PURE__ */ new Set();
      this.isRunning = false;
      this.apiClient = apiClient;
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
})();
//# sourceMappingURL=task-queue.js.map
