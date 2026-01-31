/**
 * Scraping Queue
 * In-memory task queue for scraping jobs
 */

import { v4 as uuidv4 } from 'uuid';
import {
  ScrapingTask,
  ScrapingResult,
  TaskFilter,
  QueueStatistics,
} from '../types/scraping.types';

/**
 * Scraping Queue
 * Manages scraping tasks with priority, retry logic, and status tracking
 */
export class ScrapingQueue {
  private pending: ScrapingTask[] = [];
  private processing: Map<string, ScrapingTask> = new Map();
  private completed: Map<string, ScrapingResult> = new Map();
  private completedTasks: Map<string, ScrapingTask> = new Map(); // Store completed tasks
  private failed: Map<string, ScrapingTask> = new Map();

  /**
   * Enqueue a new scraping task
   */
  async enqueue(task: ScrapingTask): Promise<void> {
    // Ensure task has required fields
    if (!task.id) {
      task.id = uuidv4();
    }

    if (!task.createdAt) {
      task.createdAt = new Date();
    }

    if (!task.status) {
      task.status = 'pending';
    }

    // Set defaults for context
    if (!task.context) {
      task.context = {
        priority: 5,
        timeout: 30000,
        retryCount: 0,
      };
    }

    // Add to pending queue
    this.pending.push(task);
    this.sortPendingQueue();

    console.log(`📥 Enqueued task ${task.id} for ${task.platformId} (${task.action})`);
  }

  /**
   * Create and enqueue a task from minimal data
   */
  async createTask(
    platformId: string,
    action: ScrapingTask['action'],
    target: ScrapingTask['target'],
    options?: Partial<ScrapingTask>
  ): Promise<ScrapingTask> {
    const task: ScrapingTask = {
      id: uuidv4(),
      platformId,
      action,
      target,
      context: {
        priority: options?.context?.priority ?? 5,
        timeout: options?.context?.timeout ?? 30000,
        retryCount: 0,
        maxRetries: options?.context?.maxRetries ?? 3,
      },
      createdAt: new Date(),
      status: 'pending',
      ...options,
    };

    await this.enqueue(task);
    return task;
  }

  /**
   * Poll for pending tasks
   * Returns tasks that are ready to be processed
   */
  async poll(
    platformId?: string,
    limit: number = 10,
    filters?: Partial<TaskFilter>
  ): Promise<ScrapingTask[]> {
    let tasks = this.pending;

    // Filter by platform if specified
    if (platformId) {
      tasks = tasks.filter(t => t.platformId === platformId);
    }

    // Apply additional filters
    if (filters) {
      if (filters.status) {
        tasks = tasks.filter(t => t.status === filters.status);
      }
      if (filters.action) {
        tasks = tasks.filter(t => t.action === filters.action);
      }
      if (filters.priorityMin !== undefined) {
        tasks = tasks.filter(t => t.context.priority >= filters.priorityMin!);
      }
      if (filters.priorityMax !== undefined) {
        tasks = tasks.filter(t => t.context.priority <= filters.priorityMax!);
      }
      if (filters.createdAfter) {
        tasks = tasks.filter(t => t.createdAt >= filters.createdAfter!);
      }
      if (filters.createdBefore) {
        tasks = tasks.filter(t => t.createdAt <= filters.createdBefore!);
      }
    }

    // Check for scheduled tasks that are ready
    const now = new Date();
    tasks = tasks.filter(t => {
      if (!t.scheduledAt) return true;
      return t.scheduledAt <= now;
    });

    // Return top N tasks (don't remove from queue)
    return tasks.slice(0, limit);
  }

  /**
   * Start processing a task
   * Moves task from pending to processing
   */
  async startProcessing(taskId: string): Promise<ScrapingTask | null> {
    const index = this.pending.findIndex(t => t.id === taskId);

    if (index === -1) {
      console.warn(`⚠️  Task ${taskId} not found in pending queue`);
      return null;
    }

    // Remove from pending
    const task = this.pending.splice(index, 1)[0];

    // Update status
    task.status = 'processing';
    task.startedAt = new Date();

    // Add to processing
    this.processing.set(taskId, task);

    console.log(`⚙️  Started processing task ${taskId}`);
    return task;
  }

  /**
   * Complete a task with a result
   * Moves task from processing to completed
   */
  async complete(taskId: string, result: ScrapingResult): Promise<void> {
    // Verify task is in processing
    if (!this.processing.has(taskId)) {
      throw new Error(`Task ${taskId} is not in processing state`);
    }

    // Get the task
    const task = this.processing.get(taskId)!;
    task.status = 'completed';
    task.completedAt = new Date();

    // Calculate execution time
    if (task.startedAt) {
      result.executionTime = task.completedAt.getTime() - task.startedAt.getTime();
    }

    // Move to completed
    this.processing.delete(taskId);
    this.completed.set(taskId, result);
    this.completedTasks.set(taskId, task); // Also store the completed task

    console.log(`✅ Completed task ${taskId} (${result.executionTime}ms)`);
  }

  /**
   * Fail a task with an error
   * Moves task to failed or requeues for retry
   */
  async fail(taskId: string, error: string, retryable: boolean = true): Promise<void> {
    // Verify task is in processing
    if (!this.processing.has(taskId)) {
      throw new Error(`Task ${taskId} is not in processing state`);
    }

    const task = this.processing.get(taskId)!;
    const maxRetries = task.context.maxRetries ?? 3;

    // Check if we should retry
    if (retryable && task.context.retryCount < maxRetries) {
      // Increment retry count
      task.context.retryCount++;
      task.status = 'pending';
      task.lastError = error;

      // Move back to pending with delay
      this.processing.delete(taskId);

      // Schedule retry with exponential backoff (2^retryCount minutes)
      const retryDelay = Math.pow(2, task.context.retryCount) * 60 * 1000;
      task.scheduledAt = new Date(Date.now() + retryDelay);

      this.pending.push(task);
      this.sortPendingQueue();

      console.log(`🔄 Retry ${task.context.retryCount}/${maxRetries} scheduled for task ${taskId}`);
    } else {
      // Mark as failed
      task.status = 'failed';
      task.lastError = error;
      task.completedAt = new Date();

      this.processing.delete(taskId);
      this.failed.set(taskId, task);

      console.log(`❌ Task ${taskId} failed: ${error}`);
    }
  }

  /**
   * Cancel a pending task
   */
  async cancel(taskId: string): Promise<boolean> {
    const index = this.pending.findIndex(t => t.id === taskId);

    if (index === -1) {
      return false;
    }

    const task = this.pending.splice(index, 1)[0];
    task.status = 'failed';
    task.lastError = 'Cancelled by user';
    task.completedAt = new Date();

    this.failed.set(taskId, task);

    console.log(`🚫 Cancelled task ${taskId}`);
    return true;
  }

  /**
   * Get task by ID
   */
  getTask(taskId: string): ScrapingTask | null {
    // Check all queues
    const pending = this.pending.find(t => t.id === taskId);
    if (pending) return pending;

    const processing = this.processing.get(taskId);
    if (processing) return processing;

    const failed = this.failed.get(taskId);
    if (failed) return failed;

    // Check completed tasks
    const completedTask = this.completedTasks.get(taskId);
    if (completedTask) {
      return completedTask;
    }

    return null;
  }

  /**
   * Get result for a task
   */
  getResult(taskId: string): ScrapingResult | null {
    return this.completed.get(taskId) || null;
  }

  /**
   * Get all results (optionally filtered)
   */
  getResults(platformId?: string, limit?: number): ScrapingResult[] {
    let results = Array.from(this.completed.values());

    if (platformId) {
      results = results.filter(r => r.platformId === platformId);
    }

    // Sort by timestamp (newest first)
    results.sort((a, b) => {
      const aTime = a.timestamp instanceof Date ? a.timestamp.getTime() : new Date(a.timestamp).getTime();
      const bTime = b.timestamp instanceof Date ? b.timestamp.getTime() : new Date(b.timestamp).getTime();
      return bTime - aTime;
    });

    if (limit) {
      results = results.slice(0, limit);
    }

    return results;
  }

  /**
   * Get queue statistics
   */
  getStatistics(): QueueStatistics {
    const stats: QueueStatistics = {
      total: 0,
      byStatus: {
        pending: this.pending.length,
        processing: this.processing.size,
        completed: this.completed.size,
        failed: this.failed.size,
      },
      byPlatform: {},
      avgProcessingTime: 0,
      successRate: 0,
      processing: this.processing.size,
    };

    stats.total = stats.byStatus.pending + stats.byStatus.processing +
                  stats.byStatus.completed + stats.byStatus.failed;

    // Count by platform
    const countPlatform = (task: ScrapingTask) => {
      stats.byPlatform[task.platformId] = (stats.byPlatform[task.platformId] || 0) + 1;
    };

    this.pending.forEach(countPlatform);
    this.processing.forEach(countPlatform);
    this.failed.forEach(countPlatform);

    // Calculate average processing time and success rate
    let totalProcessingTime = 0;
    let completedCount = 0;

    for (const result of Array.from(this.completed.values())) {
      totalProcessingTime += result.executionTime;
      completedCount++;

      if (result.success) {
        stats.byPlatform[result.platformId] = (stats.byPlatform[result.platformId] || 0) + 1;
      }
    }

    if (completedCount > 0) {
      stats.avgProcessingTime = totalProcessingTime / completedCount;
      stats.successRate = (this.completed.size / (this.completed.size + this.failed.size)) * 100;
    }

    return stats;
  }

  /**
   * Clear old completed tasks
   */
  clearCompleted(olderThan: Date = new Date(Date.now() - 24 * 60 * 60 * 1000)): number {
    let cleared = 0;

    for (const [taskId, result] of Array.from(this.completed.entries())) {
      if (result.timestamp < olderThan) {
        this.completed.delete(taskId);
        this.completedTasks.delete(taskId); // Also clear from completedTasks
        cleared++;
      }
    }

    // Also clear old failed tasks
    for (const [taskId, task] of Array.from(this.failed.entries())) {
      if (task.completedAt && task.completedAt < olderThan) {
        this.failed.delete(taskId);
        cleared++;
      }
    }

    if (cleared > 0) {
      console.log(`🧹 Cleared ${cleared} old tasks`);
    }

    return cleared;
  }

  /**
   * Clear all tasks (useful for testing)
   */
  clearAll(): void {
    this.pending = [];
    this.processing.clear();
    this.completed.clear();
    this.completedTasks.clear(); // Also clear completedTasks
    this.failed.clear();
    console.log('🧹 Cleared all tasks');
  }

  /**
   * Sort pending queue by priority and scheduled time
   */
  private sortPendingQueue(): void {
    this.pending.sort((a, b) => {
      // Scheduled tasks come first
      const now = new Date();

      const aScheduled = a.scheduledAt && a.scheduledAt <= now;
      const bScheduled = b.scheduledAt && b.scheduledAt <= now;

      if (aScheduled && !bScheduled) return -1;
      if (!aScheduled && bScheduled) return 1;

      // Then by priority (higher first)
      if (a.context.priority !== b.context.priority) {
        return b.context.priority - a.context.priority;
      }

      // Then by creation time (older first)
      return a.createdAt.getTime() - b.createdAt.getTime();
    });
  }

  /**
   * Get queue status for debugging
   */
  getDebugInfo(): {
    pending: number;
    processing: number;
    completed: number;
    failed: number;
    total: number;
  } {
    return {
      pending: this.pending.length,
      processing: this.processing.size,
      completed: this.completed.size,
      failed: this.failed.size,
      total: this.pending.length + this.processing.size + this.completed.size + this.failed.size,
    };
  }
}

// Global singleton instance
export const scrapingQueue = new ScrapingQueue();
