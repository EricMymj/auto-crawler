import { Router } from 'express';
import { AuthenticatedRequest } from '../middleware/apiKeyAuth';
import { ApiError } from '../middleware/errorHandler';
import { profileManager } from '../server';

const router = Router();

/**
 * GET /api/v1/profiles
 * List all profiles
 */
router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const profiles = profileManager.getProfiles();

    // Transform profiles for API response
    const apiProfiles = profiles.map((p: any) => ({
      id: p.profileId,
      name: p.profileId,
      platform: 'chrome',
      status: 'active',
      lastUsed: null,
      createdAt: null
    }));

    res.json({
      success: true,
      data: apiProfiles,
      total: apiProfiles.length
    });
  } catch (error) {
    next(new ApiError(500, 'Failed to fetch profiles', 'FETCH_ERROR'));
  }
});

/**
 * GET /api/v1/profiles/:id
 * Get a specific profile
 */
router.get('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const profiles = profileManager.getProfiles();
    const profile = profiles.find((p: any) => p.profileId === req.params.id);

    if (!profile) {
      return next(new ApiError(404, 'Profile not found', 'NOT_FOUND'));
    }

    res.json({
      success: true,
      data: {
        id: profile.profileId,
        name: profile.profileId,
        platform: 'chrome',
        status: 'active',
        lastUsed: null,
        createdAt: null
      }
    });
  } catch (error) {
    next(new ApiError(500, 'Failed to fetch profile', 'FETCH_ERROR'));
  }
});

/**
 * POST /api/v1/profiles
 * Create a new profile
 */
router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { name, platform = 'chrome' } = req.body;

    if (!name) {
      return next(new ApiError(400, 'Profile name is required', 'VALIDATION_ERROR'));
    }

    const profile = await profileManager.createProfile(name, {
      executablePath: undefined
    });

    res.status(201).json({
      success: true,
      data: {
        id: name,
        name: name,
        platform: platform,
        status: 'needs_auth',
        createdAt: new Date()
      }
    });
  } catch (error: any) {
    if (error.message?.includes('already exists')) {
      next(new ApiError(409, 'Profile already exists', 'DUPLICATE'));
    } else {
      next(new ApiError(500, 'Failed to create profile', 'CREATE_ERROR'));
    }
  }
});

/**
 * DELETE /api/v1/profiles/:id
 * Delete a profile
 */
router.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    await profileManager.deleteProfile(req.params.id);

    res.json({
      success: true,
      message: 'Profile deleted successfully'
    });
  } catch (error: any) {
    if (error.message?.includes('not found')) {
      next(new ApiError(404, 'Profile not found', 'NOT_FOUND'));
    } else {
      next(new ApiError(500, 'Failed to delete profile', 'DELETE_ERROR'));
    }
  }
});

export default router;