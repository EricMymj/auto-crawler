import { Router } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.middleware';
import { ApiError } from '../middleware/errorHandler';
import { orchestrator, io } from '../server';
import { v4 as uuidv4 } from 'uuid';
import { DatabaseService } from '../services/database.service';

const router = Router();

// Initialize database service
let db: DatabaseService;

/**
 * GET /api/v1/submissions
 * List all submissions
 */
router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    // Initialize DB if needed
    if (!db) {
      db = DatabaseService.getInstance();
    }

    // Get queue status from orchestrator
    const queueStatus = orchestrator.getQueueStatus();

    // Get filters from query params
    const filters: any = {};
    if (req.query.status) filters.status = req.query.status;
    if (req.query.platform) filters.platform = req.query.platform;
    if (req.query.campaign_id) filters.campaign_id = req.query.campaign_id;

    // Fetch from database if available
    let allSubmissions = [];
    if (process.env.SUPABASE_URL && req.userId) {
      allSubmissions = await db.listSubmissions(req.userId, filters);
    } else {
      // Fallback to in-memory for demo mode
      const memorySubmissions = globalThis.submissions || new Map();
      allSubmissions = Array.from(memorySubmissions.values());
    }

    res.json({
      success: true,
      data: allSubmissions,
      queue: queueStatus,
      total: allSubmissions.length
    });
  } catch (error) {
    next(new ApiError(500, 'Failed to fetch submissions', 'FETCH_ERROR'));
  }
});

/**
 * POST /api/v1/submissions
 * Create a new submission
 */
router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { platformId, platform, profileId, content, priority = 5 } = req.body;

    // Validate required fields
    const platformName = platform || platformId;
    if (!platformName) {
      return next(new ApiError(400, 'Platform is required', 'VALIDATION_ERROR'));
    }

    if (!content || !content.title) {
      return next(new ApiError(400, 'Content with title is required', 'VALIDATION_ERROR'));
    }

    // Initialize DB if needed
    if (!db) {
      db = DatabaseService.getInstance();
    }

    // Create submission ID
    const submissionId = uuidv4();

    // Create submission record
    const submissionData = {
      id: submissionId,
      user_id: req.userId || 'demo-user',
      api_key_id: req.apiKeyId || 'demo-key',
      campaign_id: req.body.campaignId || null,
      platform: platformName,
      profile_id: profileId || null,
      content,
      status: 'pending' as const,
      progress: 0,
      priority,
      attempts: 0,
      max_attempts: 3
    };

    // Store in database if available
    let submission;
    if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
      submission = await db.createSubmission(submissionData);

      // Track event
      await db.trackEvent({
        user_id: req.userId!,
        api_key_id: req.apiKeyId,
        event_type: 'submission_created',
        platform: platformName,
        submission_id: submissionId,
        metrics: { priority }
      });
    } else {
      // Fallback to in-memory for demo mode
      submission = {
        ...submissionData,
        created_at: new Date(),
        updated_at: new Date()
      };

      // Store in global memory map
      if (!globalThis.submissions) {
        globalThis.submissions = new Map();
      }
      globalThis.submissions.set(submissionId, submission);
    }

    // Add job to orchestrator queue
    let job;
    try {
      job = await orchestrator.addJob(platformName, content, profileId, {
        id: submissionId,
        priority,
        campaignId: req.body.campaignId
      });
    } catch (error: any) {
      // For MVP, if no profile available, create a demo submission
      if (error.message?.includes('No profiles available')) {
        console.log('Note: Creating demo submission without profile');
        job = { id: submissionId, status: 'pending' };

        // Update status to processing
        if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
          await db.updateSubmission(submissionId, {
            status: 'processing',
            started_at: new Date()
          });
        }

        // Simulate processing after delay
        setTimeout(async () => {
          if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
            await db.updateSubmission(submissionId, {
              status: 'completed',
              progress: 100,
              completed_at: new Date(),
              result: { demo: true, message: 'Demo submission completed' }
            });
          }

          io.to(`submission:${submissionId}`).emit('submission-update', {
            submissionId,
            status: 'completed',
            progress: 100,
            message: 'Demo submission completed (no actual submission made)'
          });
        }, 3000);
      } else {
        throw error;
      }
    }

    // Set up job event listeners
    orchestrator.on(`job:${submissionId}:progress`, async (progress) => {
      // Update in database
      if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
        await db.updateSubmission(submissionId, {
          progress: progress.progress,
          status: 'processing'
        });
      } else {
        // Update in memory
        const sub = globalThis.submissions?.get(submissionId);
        if (sub) {
          sub.progress = progress.progress;
          sub.status = 'processing';
          sub.updated_at = new Date();
        }
      }

      // Emit WebSocket update
      io.to(`submission:${submissionId}`).emit('submission-update', {
        submissionId,
        status: 'processing',
        progress: progress.progress,
        message: progress.message
      });
    });

    orchestrator.on(`job:${submissionId}:completed`, async (result) => {
      // Update in database
      if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
        await db.updateSubmission(submissionId, {
          status: 'completed',
          progress: 100,
          result,
          completed_at: new Date()
        });

        // Track completion event
        await db.trackEvent({
          user_id: req.userId!,
          api_key_id: req.apiKeyId,
          event_type: 'submission_completed',
          platform: platformName,
          submission_id: submissionId,
          metrics: { duration_ms: Date.now() - submission.created_at.getTime() }
        });
      } else {
        // Update in memory
        const sub = globalThis.submissions?.get(submissionId);
        if (sub) {
          sub.status = 'completed';
          sub.result = result;
          sub.progress = 100;
          sub.updated_at = new Date();
          sub.completed_at = new Date();
        }
      }

      // Emit WebSocket update
      io.to(`submission:${submissionId}`).emit('submission-update', {
        submissionId,
        status: 'completed',
        progress: 100,
        result
      });
    });

    orchestrator.on(`job:${submissionId}:failed`, async (error) => {
      // Update in database
      if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
        await db.requeueSubmission(submissionId, error.message);

        // Track failure event
        await db.trackEvent({
          user_id: req.userId!,
          api_key_id: req.apiKeyId,
          event_type: 'submission_failed',
          platform: platformName,
          submission_id: submissionId,
          metrics: { error: error.message }
        });
      } else {
        // Update in memory
        const sub = globalThis.submissions?.get(submissionId);
        if (sub) {
          sub.status = 'failed';
          sub.error_message = error.message;
          sub.updated_at = new Date();
        }
      }

      // Emit WebSocket update
      io.to(`submission:${submissionId}`).emit('submission-update', {
        submissionId,
        status: 'failed',
        error: error.message
      });
    });

    res.status(201).json({
      success: true,
      data: submission
    });
  } catch (error: any) {
    next(new ApiError(500, error.message || 'Failed to create submission', 'CREATE_ERROR'));
  }
});

/**
 * GET /api/v1/submissions/:id
 * Get submission details
 */
router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    // Initialize DB if needed
    if (!db) {
      db = DatabaseService.getInstance();
    }

    let submission;
    if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
      submission = await db.getSubmission(req.params.id);
    } else {
      // Fallback to in-memory
      submission = globalThis.submissions?.get(req.params.id);
    }

    if (!submission) {
      return next(new ApiError(404, 'Submission not found', 'NOT_FOUND'));
    }

    res.json({
      success: true,
      data: submission
    });
  } catch (error) {
    next(new ApiError(500, 'Failed to fetch submission', 'FETCH_ERROR'));
  }
});

/**
 * GET /api/v1/submissions/:id/logs
 * Get submission logs (placeholder for MVP)
 */
router.get('/:id/logs', async (req: AuthenticatedRequest, res, next) => {
  try {
    // Initialize DB if needed
    if (!db) {
      db = DatabaseService.getInstance();
    }

    let submission;
    if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
      submission = await db.getSubmission(req.params.id);
    } else {
      submission = globalThis.submissions?.get(req.params.id);
    }

    if (!submission) {
      return next(new ApiError(404, 'Submission not found', 'NOT_FOUND'));
    }

    // For MVP, return basic logs
    const logs = [
      {
        timestamp: submission.created_at || submission.createdAt,
        level: 'info',
        message: 'Submission created'
      }
    ];

    if (submission.started_at) {
      logs.push({
        timestamp: submission.started_at,
        level: 'info',
        message: 'Processing started'
      });
    }

    if (submission.status === 'processing') {
      logs.push({
        timestamp: submission.updated_at || submission.updatedAt,
        level: 'info',
        message: `Processing... ${submission.progress || 0}%`
      });
    }

    if (submission.status === 'completed') {
      logs.push({
        timestamp: submission.completed_at || submission.completedAt,
        level: 'success',
        message: 'Submission completed successfully'
      });
    }

    if (submission.status === 'failed') {
      logs.push({
        timestamp: submission.updated_at || submission.updatedAt,
        level: 'error',
        message: submission.error_message || submission.error || 'Submission failed'
      });
    }

    res.json({
      success: true,
      data: logs
    });
  } catch (error) {
    next(new ApiError(500, 'Failed to fetch logs', 'FETCH_ERROR'));
  }
});

/**
 * POST /api/v1/submissions/:id/retry
 * Retry a failed submission
 */
router.post('/:id/retry', async (req: AuthenticatedRequest, res, next) => {
  try {
    // Initialize DB if needed
    if (!db) {
      db = DatabaseService.getInstance();
    }

    let submission;
    if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
      submission = await db.getSubmission(req.params.id);
    } else {
      submission = globalThis.submissions?.get(req.params.id);
    }

    if (!submission) {
      return next(new ApiError(404, 'Submission not found', 'NOT_FOUND'));
    }

    if (submission.status !== 'failed') {
      return next(new ApiError(400, 'Only failed submissions can be retried', 'INVALID_STATUS'));
    }

    // Check max attempts
    if (submission.attempts >= submission.max_attempts) {
      return next(new ApiError(400, 'Maximum retry attempts exceeded', 'MAX_ATTEMPTS'));
    }

    // Reset submission status
    if (process.env.SUPABASE_URL && req.userId !== 'demo-user') {
      submission = await db.updateSubmission(req.params.id, {
        status: 'queued',
        error_message: null,
        attempts: submission.attempts + 1
      });
    } else {
      submission.status = 'queued';
      submission.error_message = null;
      submission.attempts = (submission.attempts || 0) + 1;
      submission.updated_at = new Date();
    }

    // Re-add to queue
    await orchestrator.addJob(
      submission.platform || submission.platformId,
      submission.content,
      submission.profile_id || submission.profileId,
      {
        id: submission.id,
        priority: submission.priority,
        campaignId: submission.campaign_id || submission.campaignId
      }
    );

    res.json({
      success: true,
      data: submission
    });
  } catch (error: any) {
    next(new ApiError(500, 'Failed to retry submission', 'RETRY_ERROR'));
  }
});

export default router;