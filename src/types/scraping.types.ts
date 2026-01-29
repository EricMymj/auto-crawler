/**
 * Scraping System Types
 * Core types for the multi-platform scraping system
 */

/**
 * Scraping task actions
 */
export type ScrapingAction = 'scrape-list' | 'scrape-detail' | 'scrape-metrics';

/**
 * Scraping task status
 */
export type ScrapingTaskStatus = 'pending' | 'processing' | 'completed' | 'failed';

/**
 * Scraping task context
 */
export interface ScrapingTaskContext {
  /** Priority 1-10, higher = more important, default 5 */
  priority: number;
  /** Timeout in milliseconds, default 30000 */
  timeout: number;
  /** Current retry attempt */
  retryCount: number;
  /** Maximum retries allowed */
  maxRetries?: number;
}

/**
 * Scraping task target
 */
export interface ScrapingTarget {
  /** Specific URL to scrape (optional) */
  url?: string;
  /** Search query (optional) */
  query?: string;
  /** Platform-specific filters */
  filters?: Record<string, any>;
}

/**
 * Scraping task
 * Represents a scraping job to be executed by the extension
 */
export interface ScrapingTask {
  /** Unique task identifier (UUID) */
  id: string;
  /** Platform identifier (e.g., 'hot100ai', 'producthunt') */
  platformId: string;
  /** Action to perform */
  action: ScrapingAction;
  /** Target specification */
  target: ScrapingTarget;
  /** Task context */
  context: ScrapingTaskContext;
  /** Creation timestamp */
  createdAt: Date;
  /** Scheduled time (optional, for delayed execution) */
  scheduledAt?: Date;
  /** Current status */
  status: ScrapingTaskStatus;
  /** Last error message (if failed) */
  lastError?: string;
  /** Processing start time */
  startedAt?: Date;
  /** Completion time */
  completedAt?: Date;
}

/**
 * Page information for list scraping
 */
export interface PageInfo {
  /** Current page number */
  currentPage: number;
  /** Total pages available */
  totalPages: number;
  /** Whether there's a next page */
  hasNextPage: boolean;
  /** Total items (if known) */
  totalItems?: number;
}

/**
 * Scraped item
 * Represents a single item scraped from a platform
 */
export interface ScrapedItem {
  /** Unique identifier (platform-specific) */
  id: string;
  /** Item title */
  title: string;
  /** Item description */
  description: string;
  /** Item URL */
  url: string;
  /** Thumbnail image URL */
  thumbnail?: string;
  /** Platform-specific metadata */
  metadata: Record<string, any>;
  /** When this item was scraped */
  scrapedAt: Date;
}

/**
 * Scraped metrics
 * Platform-specific metrics data
 */
export interface ScrapedMetrics {
  /** Metric name */
  name: string;
  /** Metric value */
  value: number | string;
  /** Unit (e.g., 'votes', 'views', 'comments') */
  unit?: string;
  /** Additional metadata */
  metadata?: Record<string, any>;
}

/**
 * Scraping result data
 */
export interface ScrapingResultData {
  /** List of scraped items (for scrape-list) */
  items?: ScrapedItem[];
  /** Single item detail (for scrape-detail) */
  detail?: ScrapedItem;
  /** Platform metrics (for scrape-metrics) */
  metrics?: ScrapedMetrics[];
  /** Page information */
  pageInfo?: PageInfo;
}

/**
 * Scraping result
 * Result returned by extension after executing a task
 */
export interface ScrapingResult {
  /** Task ID this result belongs to */
  taskId: string;
  /** Platform identifier */
  platformId: string;
  /** Whether scraping succeeded */
  success: boolean;
  /** Scraped data */
  data: ScrapingResultData;
  /** Errors encountered (non-fatal) */
  errors?: Array<{
    code: string;
    message: string;
    stack?: string;
  }>;
  /** Result timestamp */
  timestamp: Date;
  /** Execution time in milliseconds */
  executionTime: number;
}

/**
 * Scraping capabilities
 * Describes what a platform adapter can scrape
 */
export interface ScrapingCapabilities {
  /** Can scrape item lists */
  scrapeList: boolean;
  /** Can scrape item details */
  scrapeDetail: boolean;
  /** Can scrape platform metrics */
  scrapeMetrics: boolean;
  /** Maximum items per page (for pagination) */
  maxItemsPerPage: number;
  /** Supported filters */
  supportedFilters?: string[];
  /** Rate limits (requests per minute) */
  rateLimit?: {
    requests: number;
    perMinutes: number;
  };
}

/**
 * Platform scraping info
 * Returned by platform discovery endpoint
 */
export interface PlatformScrapingInfo {
  /** Platform identifier */
  id: string;
  /** Platform name */
  name: string;
  /** Platform type */
  type: 'product-launch' | 'social-media' | 'community' | 'custom';
  /** Scraping capabilities */
  capabilities: ScrapingCapabilities;
  /** Example URL pattern */
  urlPattern?: string;
  /** Whether platform requires authentication */
  requiresAuth: boolean;
}

/**
 * Task filter options
 */
export interface TaskFilter {
  /** Filter by platform ID */
  platformId?: string;
  /** Filter by status */
  status?: ScrapingTaskStatus;
  /** Filter by action type */
  action?: ScrapingAction;
  /** Filter by priority range */
  priorityMin?: number;
  priorityMax?: number;
  /** Filter by creation date */
  createdAfter?: Date;
  createdBefore?: Date;
}

/**
 * Queue statistics
 */
export interface QueueStatistics {
  /** Total tasks in queue */
  total: number;
  /** Tasks by status */
  byStatus: Record<ScrapingTaskStatus, number>;
  /** Tasks by platform */
  byPlatform: Record<string, number>;
  /** Average processing time (ms) */
  avgProcessingTime: number;
  /** Success rate (percentage) */
  successRate: number;
  /** Tasks currently processing */
  processing: number;
}

/**
 * API response wrappers
 */
export interface TasksResponse {
  tasks: ScrapingTask[];
  total: number;
}

export interface TaskResponse {
  task: ScrapingTask;
}

export interface ResultResponse {
  result: ScrapingResult;
}

export interface PlatformsResponse {
  platforms: PlatformScrapingInfo[];
}
