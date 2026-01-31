/**
 * API Client for Browser Extension
 * Handles communication with the scraping API server
 */
/**
 * API Client for scraping extension
 */
export class APIClient {
    constructor(config) {
        this.config = config;
    }
    /**
     * Get stored API key from chrome.storage
     */
    static async fromStorage() {
        return new Promise((resolve, reject) => {
            chrome.storage.local.get(['apiURL', 'apiKey'], (result) => {
                const apiURL = result.apiURL || 'http://localhost:4000';
                const apiKey = result.apiKey;
                if (!apiKey) {
                    reject(new Error('API key not found. Please set it in extension popup.'));
                    return;
                }
                resolve(new APIClient({
                    baseURL: apiURL,
                    apiKey: apiKey,
                    pollingInterval: 30000, // 30 seconds
                    timeout: 30000,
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
            'Content-Type': 'application/json',
            'X-API-Key': this.config.apiKey,
        };
        const response = await fetch(url, {
            ...options,
            headers,
        });
        if (!response.ok) {
            const error = await response.json().catch(() => ({ error: 'Unknown error' }));
            throw new Error(error.error || error.message || `HTTP ${response.status}`);
        }
        return response.json();
    }
    /**
     * Poll for pending tasks
     */
    async pollTasks(platformId) {
        const platformParam = platformId ? `?platformId=${platformId}` : '';
        const response = await this.request(`/api/v1/scraping/tasks/pending${platformParam}`);
        return response.tasks || [];
    }
    /**
     * Get task status
     */
    async getTask(taskId) {
        const response = await this.request(`/api/v1/scraping/tasks/${taskId}`);
        if (!response.task) {
            throw new Error(`Task ${taskId} not found`);
        }
        return {
            task: response.task,
            result: response.result,
        };
    }
    /**
     * Start processing a task
     */
    async startTask(taskId) {
        const response = await this.request(`/api/v1/scraping/tasks/${taskId}/start`, { method: 'POST' });
        return response.task;
    }
    /**
     * Submit scraping result
     */
    async submitResult(taskId, result) {
        await this.request(`/api/v1/scraping/tasks/${taskId}/result`, {
            method: 'POST',
            body: JSON.stringify(result),
        });
    }
    /**
     * Report task failure
     */
    async reportFailure(taskId, error) {
        await this.submitResult(taskId, {
            taskId: taskId,
            platformId: 'unknown',
            success: false,
            data: {},
            errors: [
                {
                    code: 'SCRAPER_ERROR',
                    message: error,
                },
            ],
            timestamp: new Date().toISOString(),
            executionTime: 0,
        });
    }
    /**
     * Get available platforms
     */
    async getPlatforms() {
        const response = await this.request('/api/v1/scraping/platforms');
        return response.platforms || [];
    }
    /**
     * Get statistics
     */
    async getStats() {
        const response = await this.request('/api/v1/scraping/stats');
        return {
            queue: response.queue || {},
            adapters: response.adapters || [],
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
}
//# sourceMappingURL=api-client.js.map