import { Router } from 'express';
import { AuthenticatedRequest } from '../middleware/apiKeyAuth';
import { ApiError } from '../middleware/errorHandler';
import { campaignManager, io } from '../server';

const router = Router();

/**
 * GET /api/v1/campaigns
 * List all campaigns
 */
router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const campaigns = campaignManager.getCampaigns();

    res.json({
      success: true,
      data: campaigns,
      total: campaigns.length
    });
  } catch (error) {
    next(new ApiError(500, 'Failed to fetch campaigns', 'FETCH_ERROR'));
  }
});

/**
 * POST /api/v1/campaigns
 * Create a new campaign
 */
router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { name, description, content, platforms, schedule } = req.body;

    // Validate required fields
    if (!name) {
      return next(new ApiError(400, 'Campaign name is required', 'VALIDATION_ERROR'));
    }

    if (!content || !content.title) {
      return next(new ApiError(400, 'Content with title is required', 'VALIDATION_ERROR'));
    }

    if (!platforms || !Array.isArray(platforms) || platforms.length === 0) {
      return next(new ApiError(400, 'At least one platform is required', 'VALIDATION_ERROR'));
    }

    // Create campaign
    const campaign = await campaignManager.createCampaign({
      name,
      description,
      content,
      platforms,
      schedule: schedule || { type: 'immediate' }
    });

    res.status(201).json({
      success: true,
      data: campaign
    });
  } catch (error: any) {
    next(new ApiError(500, error.message || 'Failed to create campaign', 'CREATE_ERROR'));
  }
});

/**
 * GET /api/v1/campaigns/:id
 * Get campaign details
 */
router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const campaign = campaignManager.getCampaign(req.params.id);

    if (!campaign) {
      return next(new ApiError(404, 'Campaign not found', 'NOT_FOUND'));
    }

    res.json({
      success: true,
      data: campaign
    });
  } catch (error) {
    next(new ApiError(500, 'Failed to fetch campaign', 'FETCH_ERROR'));
  }
});

/**
 * POST /api/v1/campaigns/:id/start
 * Start a campaign
 */
router.post('/:id/start', async (req: AuthenticatedRequest, res, next) => {
  try {
    const campaign = campaignManager.getCampaign(req.params.id);

    if (!campaign) {
      return next(new ApiError(404, 'Campaign not found', 'NOT_FOUND'));
    }

    if (campaign.status === 'running') {
      return next(new ApiError(400, 'Campaign is already running', 'INVALID_STATUS'));
    }

    if (campaign.status === 'completed') {
      return next(new ApiError(400, 'Campaign has already completed', 'INVALID_STATUS'));
    }

    // Start the campaign
    await campaignManager.executeCampaign(req.params.id);

    // Set up progress tracking
    campaignManager.on('campaign:progress', (data) => {
      if (data.campaignId === req.params.id) {
        io.to(`campaign:${req.params.id}`).emit('campaign-update', data);
      }
    });

    res.json({
      success: true,
      data: {
        id: req.params.id,
        status: 'running',
        startedAt: new Date()
      }
    });
  } catch (error: any) {
    next(new ApiError(500, error.message || 'Failed to start campaign', 'START_ERROR'));
  }
});

/**
 * POST /api/v1/campaigns/:id/pause
 * Pause a running campaign
 */
router.post('/:id/pause', async (req: AuthenticatedRequest, res, next) => {
  try {
    const campaign = campaignManager.getCampaign(req.params.id);

    if (!campaign) {
      return next(new ApiError(404, 'Campaign not found', 'NOT_FOUND'));
    }

    if (campaign.status !== 'running') {
      return next(new ApiError(400, 'Only running campaigns can be paused', 'INVALID_STATUS'));
    }

    // Pause the campaign
    campaignManager.pauseCampaign(req.params.id);

    res.json({
      success: true,
      data: {
        id: req.params.id,
        status: 'paused',
        pausedAt: new Date()
      }
    });
  } catch (error: any) {
    next(new ApiError(500, 'Failed to pause campaign', 'PAUSE_ERROR'));
  }
});

/**
 * GET /api/v1/campaigns/:id/status
 * Get campaign status and progress
 */
router.get('/:id/status', async (req: AuthenticatedRequest, res, next) => {
  try {
    const campaign = campaignManager.getCampaign(req.params.id);

    if (!campaign) {
      return next(new ApiError(404, 'Campaign not found', 'NOT_FOUND'));
    }

    const status = campaignManager.getCampaignStatus(req.params.id);

    res.json({
      success: true,
      data: status
    });
  } catch (error) {
    next(new ApiError(500, 'Failed to fetch campaign status', 'FETCH_ERROR'));
  }
});

export default router;