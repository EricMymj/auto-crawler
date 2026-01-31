/**
 * Task Queue Manager for Browser Extension
 * Manages local task queue and polling logic
 */

import { APIClient } from './api-client';

interface QueuedTask {
  id: string;
  platformId: string;
  action: string;
  target: any;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  retryCount: number;
  maxRetries: number;
  addedAt: Date;
  startedAt?: Date;
  lastError?: string;
}

interface TaskQueueConfig {
  maxConcurrent: number;
  pollingInterval: number;
  retryDelay: number;
}

/**
 * Task executor callback type
 * Called when a task needs to be executed
 */
type TaskExecutor = (task: QueuedTask) => Promise<any>;

/**
 * Task Queue Manager
 * Manages task polling and processing in the extension
 */
export class TaskQueueManager {
  private apiClient: APIClient;
  private queue: Map<string, QueuedTask> = new Map();
  private processing: Set<string> = new Set();
  private config: TaskQueueConfig;
  private pollTimer?: number;
  private isRunning: boolean = false;
  private taskExecutor: TaskExecutor;

  constructor(apiClient: APIClient, taskExecutor: TaskExecutor, config: Partial<TaskQueueConfig> = {}) {
    this.apiClient = apiClient;
    this.taskExecutor = taskExecutor;

    this.config = {
      maxConcurrent: config.maxConcurrent || 3,
      pollingInterval: config.pollingInterval || 30000, // 30 seconds
      retryDelay: config.retryDelay || 60000, // 1 minute
    };
  }

  /**
   * Start polling for tasks
   */
  async start(): Promise<void> {
    if (this.isRunning) {
      console.log('⚠️  [Task Queue] Already running, skipping start');
      return;
    }

    this.isRunning = true;
    const timestamp = new Date().toISOString();
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');
    console.log(`🔄 [Task Queue] STARTING`);
    console.log(`   └─ Timestamp: ${timestamp}`);
    console.log(`   └─ Polling interval: ${this.config.pollingInterval}ms`);
    console.log(`   └─ Max concurrent: ${this.config.maxConcurrent}`);
    console.log(`   └─ Retry delay: ${this.config.retryDelay}ms`);
    console.log('━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━');

    // Poll immediately
    await this.poll();

    // Set up recurring poll
    this.schedulePoll();
  }

  /**
   * Stop polling for tasks
   */
  stop(): void {
    if (!this.isRunning) {
      return;
    }

    this.isRunning = false;

    if (this.pollTimer) {
      clearTimeout(this.pollTimer);
      this.pollTimer = undefined;
    }

    console.log('⏸️ Task queue stopped');
  }

  /**
   * Schedule next poll
   */
  private schedulePoll(): void {
    if (!this.isRunning) {
      console.log('⚠️  [Task Queue] Not running, skipping poll schedule');
      return;
    }

    const nextPollTime = new Date(Date.now() + this.config.pollingInterval);
    console.log(`⏰ [Task Queue] Next poll scheduled at: ${nextPollTime.toISOString()}`);

    // Use global setTimeout (service workers don't have window)
    this.pollTimer = setTimeout(() => {
      this.poll().finally(() => {
        if (this.isRunning) {
          this.schedulePoll();
        }
      });
    }, this.config.pollingInterval) as unknown as number;
  }

  /**
   * Poll for new tasks
   */
  private async poll(): Promise<void> {
    const timestamp = new Date().toISOString();
    console.log(`━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
    console.log(`🔍 [Task Queue] POLLING`);
    console.log(`   └─ Timestamp: ${timestamp}`);

    try {
      // Check capacity
      const processingCount = this.processing.size;
      const availableSlots = this.config.maxConcurrent - processingCount;

      console.log(`   └─ Processing: ${processingCount}/${this.config.maxConcurrent}`);
      console.log(`   └─ Available slots: ${availableSlots}`);

      if (processingCount >= this.config.maxConcurrent) {
        console.log(`⏳ [Task Queue] At max capacity, skipping poll`);
        return;
      }

      // Poll for tasks from API
      const tasks = await this.apiClient.pollTasks();

      if (tasks.length === 0) {
        console.log(`   └─ No new tasks found`);
        console.log(`   └─ Current queue size: ${this.queue.size}`);
        return;
      }

      console.log(`📥 [Task Queue] Received ${tasks.length} tasks from API`);

      // Add tasks to queue
      let addedCount = 0;
      let skippedCount = 0;

      for (const task of tasks) {
        // Check if already in queue
        if (this.queue.has(task.id)) {
          console.log(`⚠️  [Task Queue] Task ${task.id} already in queue, skipping`);
          skippedCount++;
          continue;
        }

        // Add to queue
        this.queue.set(task.id, {
          id: task.id,
          platformId: task.platformId,
          action: task.action,
          target: task.target,
          status: 'pending',
          retryCount: 0,
          maxRetries: task.context?.maxRetries || 3,
          addedAt: new Date(task.createdAt),
        });

        addedCount++;
        console.log(`✅ [Task Queue] Added task ${task.id.substring(0, 8)}... (${task.platformId} - ${task.action})`);
      }

      console.log(`   └─ Added: ${addedCount}, Skipped: ${skippedCount}`);
      console.log(`   └─ Total queue size: ${this.queue.size}`);

      // Process tasks
      await this.processQueue();
    } catch (error) {
      console.error(`❌ [Task Queue] Error polling tasks:`, error);
      console.error(`   └─ Error message: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  /**
   * Process queued tasks
   */
  private async processQueue(): Promise<void> {
    // Get pending tasks
    const pendingTasks = Array.from(this.queue.values()).filter(
      t => t.status === 'pending'
    );

    console.log(`🔧 [Task Queue] Processing queue...`);
    console.log(`   └─ Pending tasks: ${pendingTasks.length}`);

    if (pendingTasks.length === 0) {
      console.log(`   └─ No pending tasks to process`);
      return;
    }

    // Sort by priority (not implemented yet, using FIFO)
    pendingTasks.sort((a, b) =>
      a.addedAt.getTime() - b.addedAt.getTime()
    );

    // Process as many as we have capacity for
    const availableSlots = this.config.maxConcurrent - this.processing.size;
    const toProcess = pendingTasks.slice(0, availableSlots);

    console.log(`   └─ Available slots: ${availableSlots}`);
    console.log(`   └─ Tasks to process: ${toProcess.length}`);

    for (const task of toProcess) {
      await this.processTask(task);
    }
  }

  /**
   * Process a single task
   * Calls the task executor callback to execute the task
   */
  async processTask(task: QueuedTask): Promise<void> {
    const timestamp = new Date().toISOString();
    console.log(`⚙️  [Task Queue] Processing task: ${task.id.substring(0, 8)}...`);
    console.log(`   └─ Timestamp: ${timestamp}`);
    console.log(`   └─ Platform: ${task.platformId}`);
    console.log(`   └─ Action: ${task.action}`);
    console.log(`   └─ Target:`, task.target);

    try {
      // Mark as processing locally
      task.status = 'processing';
      task.startedAt = new Date();
      this.processing.add(task.id);

      console.log(`   └─ Status changed to: processing (local)`);
      console.log(`   └─ Notifying API server...`);

      // Notify API server that we're starting this task
      await this.apiClient.startTask(task.id);

      console.log(`   └─ API notified, calling task executor...`);

      // Call the task executor callback to execute the task
      const result = await this.taskExecutor(task);

      console.log(`✅ [Task Queue] Task executed successfully`);
      console.log(`   └─ Result:`, result);

      // Complete the task with the result
      await this.completeTask(task.id, result);
    } catch (error) {
      console.error(`❌ [Task Queue] Error processing task ${task.id}:`, error);
      await this.handleTaskFailure(task.id, error);
    }
  }

  /**
   * Mark task as completed
   */
  async completeTask(
    taskId: string,
    result: any
  ): Promise<void> {
    const task = this.queue.get(taskId);
    if (!task) {
      console.warn(`Task ${taskId} not found in queue`);
      return;
    }

    try {
      // Submit result to API
      await this.apiClient.submitResult(taskId, {
        taskId: taskId,
        platformId: task.platformId,
        success: true,
        data: result,
        timestamp: new Date().toISOString(),
        executionTime: task.startedAt
          ? Date.now() - task.startedAt.getTime()
          : 0,
      });

      // Update local state
      task.status = 'completed';
      this.queue.delete(taskId);
      this.processing.delete(taskId);

      console.log(`✅ Task ${taskId} completed`);
    } catch (error) {
      console.error(`❌ Error completing task ${taskId}:`, error);
      await this.handleTaskFailure(taskId, error);
    }
  }

  /**
   * Handle task failure
   */
  private async handleTaskFailure(
    taskId: string,
    error: any
  ): Promise<void> {
    const task = this.queue.get(taskId);
    if (!task) {
      return;
    }

    task.retryCount++;
    task.lastError = error instanceof Error ? error.message : String(error);

    // Check if we should retry
    if (task.retryCount < task.maxRetries) {
      // Requeue with delay
      task.status = 'pending';
      this.processing.delete(taskId);

      // Schedule retry
      const retryDelay = this.config.retryDelay * Math.pow(2, task.retryCount);
      console.log(
        `🔄 Retrying task ${taskId} in ${retryDelay}ms (attempt ${task.retryCount}/${task.maxRetries})`
      );

      // Use global setTimeout (service workers don't have window)
      setTimeout(() => {
        this.processTask(task);
      }, retryDelay);
    } else {
      // Mark as failed
      task.status = 'failed';
      this.queue.delete(taskId);
      this.processing.delete(taskId);

      // Report failure to API
      await this.apiClient.reportFailure(taskId, task.lastError || 'Unknown error');

      console.error(`❌ Task ${taskId} failed after ${task.retryCount} attempts`);
    }
  }

  /**
   * Get queue status
   */
  getStatus(): {
    total: number;
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    isRunning: boolean;
  } {
    const tasks = Array.from(this.queue.values());

    return {
      total: tasks.length,
      pending: tasks.filter(t => t.status === 'pending').length,
      processing: this.processing.size,
      completed: tasks.filter(t => t.status === 'completed').length,
      failed: tasks.filter(t => t.status === 'failed').length,
      isRunning: this.isRunning,
    };
  }

  /**
   * Clear completed tasks
   */
  clearCompleted(): number {
    let cleared = 0;

    for (const [taskId, task] of this.queue.entries()) {
      if (task.status === 'completed' || task.status === 'failed') {
        this.queue.delete(taskId);
        cleared++;
      }
    }

    if (cleared > 0) {
      console.log(`🧹 Cleared ${cleared} tasks from queue`);
    }

    return cleared;
  }

  /**
   * Get all tasks (for debugging)
   */
  getAllTasks(): QueuedTask[] {
    return Array.from(this.queue.values());
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<TaskQueueConfig>): void {
    this.config = { ...this.config, ...config };
  }
}
