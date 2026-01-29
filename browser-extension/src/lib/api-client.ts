/**
 * API Client for Browser Extension
 * Handles communication with the scraping API server
 */

export interface ScrapingTask {
  id: string;
  platformId: string;
  action: string;
  target: {
    url?: string;
    query?: string;
    filters?: Record<string, any>;
  };
  context: {
    priority: number;
    timeout: number;
    retryCount: number;
    maxRetries?: number;
  };
  status: string;
  createdAt: string;
  scheduledAt?: string;
}

export interface ScrapingResult {
  taskId: string;
  platformId: string;
  success: boolean;
  data: {
    items?: any[];
    detail?: any;
    metrics?: any[];
    pageInfo?: {
      currentPage: number;
      totalPages: number;
      hasNextPage: boolean;
    };
  };
  errors?: Array<{
    code: string;
    message: string;
  }>;
  timestamp: string;
  executionTime: number;
}

interface ScrapingResponse {
  success?: boolean;
  task?: ScrapingTask;
  tasks?: ScrapingTask[];
  result?: ScrapingResult;
  results?: ScrapingResult[];
  platforms?: any[];
  stats?: any;
  queue?: any;
  adapters?: any;
  error?: string;
  message?: string;
  count?: number;
  cleared?: number;
}

/**
 * API Client configuration
 */
interface APIClientConfig {
  baseURL: string;
  apiKey: string;
  pollingInterval?: number; // milliseconds
  timeout?: number; // milliseconds
}

/**
 * API Client for scraping extension
 */
export class APIClient {
  private config: APIClientConfig;

  constructor(config: APIClientConfig) {
    this.config = config;
  }

  /**
   * Get stored API key from chrome.storage
   */
  static async fromStorage(): Promise<APIClient> {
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
  private async request(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<ScrapingResponse> {
    const url = `${this.config.baseURL}${endpoint}`;

    const headers: HeadersInit = {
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
  async pollTasks(platformId?: string): Promise<ScrapingTask[]> {
    const platformParam = platformId ? `?platformId=${platformId}` : '';
    const response = await this.request(
      `/api/v1/scraping/tasks/pending${platformParam}`
    );

    return response.tasks || [];
  }

  /**
   * Get task status
   */
  async getTask(taskId: string): Promise<{ task: ScrapingTask; result?: ScrapingResult }> {
    const response = await this.request(
      `/api/v1/scraping/tasks/${taskId}`
    );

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
  async startTask(taskId: string): Promise<ScrapingTask> {
    const response = await this.request(
      `/api/v1/scraping/tasks/${taskId}/start`,
      { method: 'POST' }
    );

    return response.task!;
  }

  /**
   * Submit scraping result
   */
  async submitResult(taskId: string, result: ScrapingResult): Promise<void> {
    await this.request(
      `/api/v1/scraping/tasks/${taskId}/result`,
      {
        method: 'POST',
        body: JSON.stringify(result),
      }
    );
  }

  /**
   * Report task failure
   */
  async reportFailure(taskId: string, error: string): Promise<void> {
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
  async getPlatforms(): Promise<any[]> {
    const response = await this.request(
      '/api/v1/scraping/platforms'
    );

    return response.platforms || [];
  }

  /**
   * Get statistics
   */
  async getStats(): Promise<{ queue: any; adapters: any }> {
    const response = await this.request(
      '/api/v1/scraping/stats'
    );

    return {
      queue: response.queue || {},
      adapters: response.adapters || [],
    };
  }

  /**
   * Update configuration
   */
  updateConfig(config: Partial<APIClientConfig>): void {
    this.config = { ...this.config, ...config };
  }

  /**
   * Get current configuration
   */
  getConfig(): Readonly<APIClientConfig> {
    return { ...this.config };
  }
}
