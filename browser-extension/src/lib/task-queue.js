/**
 * Task Queue Manager for Browser Extension
 * Manages local task queue and polling logic
 */
/**
 * Task Queue Manager
 * Manages task polling and processing in the extension
 */
export class TaskQueueManager {
    constructor(apiClient, config = {}) {
        this.queue = new Map();
        this.processing = new Set();
        this.isRunning = false;
        this.apiClient = apiClient;
        this.config = {
            maxConcurrent: config.maxConcurrent || 3,
            pollingInterval: config.pollingInterval || 30000, // 30 seconds
            retryDelay: config.retryDelay || 60000, // 1 minute
        };
    }
    /**
     * Start polling for tasks
     */
    async start() {
        if (this.isRunning) {
            console.log('Task queue is already running');
            return;
        }
        this.isRunning = true;
        console.log('🔄 Task queue started');
        // Poll immediately
        await this.poll();
        // Set up recurring poll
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
            this.pollTimer = undefined;
        }
        console.log('⏸️ Task queue stopped');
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
            // Only poll if we have capacity
            if (this.processing.size >= this.config.maxConcurrent) {
                console.log('⏳ At max capacity, skipping poll');
                return;
            }
            // Poll for tasks from API
            const tasks = await this.apiClient.pollTasks();
            if (tasks.length === 0) {
                return;
            }
            console.log(`📥 Received ${tasks.length} tasks from API`);
            // Add tasks to queue
            for (const task of tasks) {
                // Check if already in queue
                if (this.queue.has(task.id)) {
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
                console.log(`✅ Added task ${task.id} to queue`);
            }
            // Process tasks
            await this.processQueue();
        }
        catch (error) {
            console.error('❌ Error polling tasks:', error);
        }
    }
    /**
     * Process queued tasks
     */
    async processQueue() {
        // Get pending tasks
        const pendingTasks = Array.from(this.queue.values()).filter(t => t.status === 'pending');
        // Sort by priority (not implemented yet, using FIFO)
        pendingTasks.sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime());
        // Process as many as we have capacity for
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
            // Mark as processing
            task.status = 'processing';
            task.startedAt = new Date();
            this.processing.add(task.id);
            // Notify background script to execute task
            // This will be handled by sending a message to the content script
            console.log(`⚙️ Processing task ${task.id} for ${task.platformId}`);
            // Emit event for background script to handle
            chrome.runtime.sendMessage({
                type: 'EXECUTE_TASK',
                task: task,
            });
        }
        catch (error) {
            console.error(`❌ Error processing task ${task.id}:`, error);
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
        }
        catch (error) {
            console.error(`❌ Error completing task ${taskId}:`, error);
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
        // Check if we should retry
        if (task.retryCount < task.maxRetries) {
            // Requeue with delay
            task.status = 'pending';
            this.processing.delete(taskId);
            // Schedule retry
            const retryDelay = this.config.retryDelay * Math.pow(2, task.retryCount);
            console.log(`🔄 Retrying task ${taskId} in ${retryDelay}ms (attempt ${task.retryCount}/${task.maxRetries})`);
            setTimeout(() => {
                this.processTask(task);
            }, retryDelay);
        }
        else {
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
    getStatus() {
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
    clearCompleted() {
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
    getAllTasks() {
        return Array.from(this.queue.values());
    }
    /**
     * Update configuration
     */
    updateConfig(config) {
        this.config = { ...this.config, ...config };
    }
}
//# sourceMappingURL=task-queue.js.map