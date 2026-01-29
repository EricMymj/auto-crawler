/**
 * Scraping API Routes
 * REST endpoints for scraping task management
 */

import { Router } from 'express';
import { v4 as uuidv4 } from 'uuid';
import { scrapingQueue } from '../../services/scraping-queue';
import { adapterRegistry } from '../../services/adapter-registry';
import { validateApiKey } from '../middleware/apiKeyAuth';
import type {
  ScrapingTask,
  ScrapingResult,
  TaskFilter,
  PlatformScrapingInfo,
} from '../../types/scraping.types';

const router = Router();

/**
 * Helper type utilities for Express route handlers
 */

/**
 * Safely get a string from req.params (handles string | string[])
 */
function getParam(param: string | string[]): string {
  return Array.isArray(param) ? param[0] : param;
}

/**
 * Safely get a string from req.query (handles string | string[] | undefined)
 */
function getQuery(value: string | string[] | undefined): string | undefined {
  if (value === undefined) return undefined;
  return Array.isArray(value) ? value[0] : value;
}

/**
 * Safely parse an int from req.query
 */
function getQueryInt(value: string | string[] | undefined, defaultValue: number = 0): number {
  if (value === undefined) return defaultValue;
  const str = Array.isArray(value) ? value[0] : value;
  const parsed = parseInt(str, 10);
  return isNaN(parsed) ? defaultValue : parsed;
}

/**
 * POST /api/v1/scraping/tasks
 * Create a new scraping task
 */
router.post('/tasks', validateApiKey, async (req, res) => {
  try {
    const { platformId, action, target, context, scheduledAt } = req.body;

    // Validate required fields
    if (!platformId) {
      return res.status(400).json({
        error: 'Missing required field: platformId',
      });
    }

    if (!action) {
      return res.status(400).json({
        error: 'Missing required field: action',
      });
    }

    // Validate platform exists
    if (!adapterRegistry.has(platformId)) {
      return res.status(400).json({
        error: `Unknown platform: ${platformId}`,
        availablePlatforms: adapterRegistry.getPlatformIds(),
      });
    }

    // Validate action
    if (!['scrape-list', 'scrape-detail', 'scrape-metrics'].includes(action)) {
      return res.status(400).json({
        error: `Invalid action: ${action}`,
        validActions: ['scrape-list', 'scrape-detail', 'scrape-metrics'],
      });
    }

    // Check if platform supports this action
    if (!adapterRegistry.canPerformAction(platformId, action)) {
      return res.status(400).json({
        error: `Platform ${platformId} does not support action: ${action}`,
      });
    }

    // Create task
    const task = await scrapingQueue.createTask(
      platformId,
      action,
      target || {},
      {
        context: context || {
          priority: 5,
          timeout: 30000,
          retryCount: 0,
          maxRetries: 3,
        },
        scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
      }
    );

    res.status(201).json({ task });
  } catch (error) {
    console.error('Error creating task:', error);
    res.status(500).json({
      error: 'Failed to create task',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/scraping/tasks
 * List all tasks (optionally filtered)
 */
router.get('/tasks', validateApiKey, async (req, res) => {
  try {
    const query: any = req.query;

    // Build filter
    const filter: Partial<TaskFilter> = {};
    if (query.platformId) {
      filter.platformId = String(query.platformId);
    }
    if (query.status) {
      filter.status = query.status as ScrapingTask['status'];
    }
    if (query.action) {
      filter.action = query.action as ScrapingTask['action'];
    }

    // Get tasks from queue (combine all queues)
    const tasks: ScrapingTask[] = [];

    // Note: This is a simplified implementation
    // In production, you'd want a more efficient way to query tasks
    const stats = scrapingQueue.getStatistics();

    // For now, just return summary stats
    res.json({
      total: stats.total,
      byStatus: stats.byStatus,
      byPlatform: stats.byPlatform,
      message: 'Use GET /tasks/pending to get pending tasks',
    });
  } catch (error) {
    console.error('Error listing tasks:', error);
    res.status(500).json({
      error: 'Failed to list tasks',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/scraping/tasks/pending
 * Get pending tasks (for extension polling)
 */
router.get('/tasks/pending', validateApiKey, async (req, res) => {
  try {
    const query: any = req.query;

    // Poll for pending tasks
    const tasks = await scrapingQueue.poll(
      query.platformId ? String(query.platformId) : undefined,
      query.limit ? parseInt(String(query.limit), 10) : 10
    );

    res.json({
      tasks,
      count: tasks.length,
    });
  } catch (error) {
    console.error('Error polling tasks:', error);
    res.status(500).json({
      error: 'Failed to poll tasks',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/scraping/tasks/:id
 * Get task status by ID
 */
router.get('/tasks/:id', validateApiKey, async (req, res) => {
  try {
    const taskId = getParam(req.params.id);
    const task = scrapingQueue.getTask(taskId);

    if (!task) {
      return res.status(404).json({
        error: 'Task not found',
        taskId: taskId,
      });
    }

    // Also get result if completed
    let result: ScrapingResult | null = null;
    if (task.status === 'completed') {
      result = scrapingQueue.getResult(taskId);
    }

    res.json({ task, result });
  } catch (error) {
    console.error('Error getting task:', error);
    res.status(500).json({
      error: 'Failed to get task',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/v1/scraping/tasks/:id/start
 * Mark task as processing (called by extension before executing)
 */
router.post('/tasks/:id/start', validateApiKey, async (req, res) => {
  try {
    const taskId = getParam(req.params.id);
    const task = await scrapingQueue.startProcessing(taskId);

    if (!task) {
      return res.status(404).json({
        error: 'Task not found or already being processed',
        taskId: taskId,
      });
    }

    res.json({ task });
  } catch (error) {
    console.error('Error starting task:', error);
    res.status(500).json({
      error: 'Failed to start task',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/v1/scraping/tasks/:id/result
 * Submit scraping result (called by extension after execution)
 */
router.post('/tasks/:id/result', validateApiKey, async (req, res) => {
  // Get task ID at function scope for use in catch block
  const taskId = getParam(req.params.id);

  try {
    const result: ScrapingResult = req.body;

    // Validate result
    if (!result.taskId) {
      result.taskId = taskId;
    }

    if (result.taskId !== taskId) {
      return res.status(400).json({
        error: 'Task ID mismatch',
        pathId: taskId,
        resultId: result.taskId,
      });
    }

    if (typeof result.success !== 'boolean') {
      return res.status(400).json({
        error: 'Missing required field: success',
      });
    }

    if (!result.timestamp) {
      result.timestamp = new Date();
    }

    if (!result.data) {
      result.data = {};
    }

    // Complete or fail the task
    if (result.success) {
      await scrapingQueue.complete(taskId, result);
    } else {
      const errorMsg = result.errors?.[0]?.message || 'Unknown error';
      await scrapingQueue.fail(taskId, errorMsg, true);
    }

    res.json({ success: true, taskId: taskId });
  } catch (error) {
    console.error('Error submitting result:', error);

    // Check if it's a known error type
    if (error instanceof Error && error.message.includes('not in processing state')) {
      return res.status(400).json({
        error: 'Task is not in processing state',
        taskId: taskId,
      });
    }

    res.status(500).json({
      error: 'Failed to submit result',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * POST /api/v1/scraping/tasks/:id/cancel
 * Cancel a pending task
 */
router.post('/tasks/:id/cancel', validateApiKey, async (req, res) => {
  try {
    const taskId = getParam(req.params.id);
    const cancelled = await scrapingQueue.cancel(taskId);

    if (!cancelled) {
      return res.status(404).json({
        error: 'Task not found or cannot be cancelled',
        taskId: taskId,
      });
    }

    res.json({ success: true, taskId: taskId });
  } catch (error) {
    console.error('Error cancelling task:', error);
    res.status(500).json({
      error: 'Failed to cancel task',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/scraping/results
 * Get scraping results (optionally filtered by platform)
 */
router.get('/results', validateApiKey, async (req, res) => {
  try {
    const query: any = req.query;

    const results = scrapingQueue.getResults(
      query.platformId ? String(query.platformId) : undefined,
      query.limit ? parseInt(String(query.limit), 10) : 50
    );

    res.json({
      results,
      count: results.length,
    });
  } catch (error) {
    console.error('Error getting results:', error);
    res.status(500).json({
      error: 'Failed to get results',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/scraping/results/:taskId
 * Get a specific scraping result
 */
router.get('/results/:taskId', validateApiKey, async (req, res) => {
  try {
    const taskId = getParam(req.params.taskId);
    const result = scrapingQueue.getResult(taskId);

    if (!result) {
      return res.status(404).json({
        error: 'Result not found',
        taskId: taskId,
      });
    }

    res.json({ result });
  } catch (error) {
    console.error('Error getting result:', error);
    res.status(500).json({
      error: 'Failed to get result',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/scraping/platforms
 * List all available scraping platforms
 */
router.get('/platforms', validateApiKey, async (req, res) => {
  try {
    const platforms = adapterRegistry.getPlatformInfo();

    res.json({ platforms });
  } catch (error) {
    console.error('Error getting platforms:', error);
    res.status(500).json({
      error: 'Failed to get platforms',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/scraping/platforms/:id
 * Get platform details and capabilities
 */
router.get('/platforms/:id', validateApiKey, async (req, res) => {
  try {
    const platformId = getParam(req.params.id);
    const platform = adapterRegistry.get(platformId);

    if (!platform) {
      return res.status(404).json({
        error: 'Platform not found',
        platformId: platformId,
      });
    }

    const capabilities = adapterRegistry.getScrapingCapabilities(platformId);

    res.json({
      id: platform.platformId,
      name: platform.platformName,
      type: platform.platformType,
      capabilities,
    });
  } catch (error) {
    console.error('Error getting platform:', error);
    res.status(500).json({
      error: 'Failed to get platform',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * GET /api/v1/scraping/stats
 * Get queue statistics
 */
router.get('/stats', validateApiKey, async (req, res) => {
  try {
    const stats = scrapingQueue.getStatistics();
    const adapterStats = adapterRegistry.getStatistics();

    res.json({
      queue: stats,
      adapters: adapterStats,
    });
  } catch (error) {
    console.error('Error getting stats:', error);
    res.status(500).json({
      error: 'Failed to get statistics',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

/**
 * DELETE /api/v1/scraping/tasks/clear
 * Clear old completed tasks (admin operation)
 */
router.delete('/tasks/clear', validateApiKey, async (req, res) => {
  try {
    const query: any = req.query;

    const date = query.olderThan
      ? new Date(String(query.olderThan))
      : new Date(Date.now() - 24 * 60 * 60 * 1000); // Default: 24 hours

    const cleared = scrapingQueue.clearCompleted(date);

    res.json({
      success: true,
      cleared,
      message: `Cleared ${cleared} old tasks`,
    });
  } catch (error) {
    console.error('Error clearing tasks:', error);
    res.status(500).json({
      error: 'Failed to clear tasks',
      message: error instanceof Error ? error.message : 'Unknown error',
    });
  }
});

export default router;
