import { Router } from 'express';
import { AuthenticatedRequest } from '../middleware/auth.middleware';
import { ApiError } from '../middleware/errorHandler';
import { DatabaseService } from '../services/database.service';

const router = Router();

/**
 * POST /api/v1/api-keys
 * Create a new API key
 */
router.post('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    const { name, permissions } = req.body;

    if (!name) {
      return next(new ApiError(400, 'API key name is required', 'VALIDATION_ERROR'));
    }

    // Demo mode check
    if (!process.env.SUPABASE_URL || req.userId === 'demo-user') {
      // Return a demo key for testing
      const demoKey = `sk_live_demo_${Date.now()}`;
      return res.status(201).json({
        success: true,
        data: {
          id: 'demo-key-id',
          name,
          key: demoKey,
          key_prefix: demoKey.substring(0, 8),
          permissions: permissions || ['*'],
          rate_limit: 100,
          created_at: new Date()
        },
        message: 'Demo API key created (not persisted)'
      });
    }

    const db = DatabaseService.getInstance();
    const { key, apiKey } = await db.createApiKey(
      req.userId!,
      name,
      permissions
    );

    // Track event
    await db.trackEvent({
      user_id: req.userId!,
      event_type: 'api_key_created',
      metrics: { key_id: apiKey.id, name }
    });

    res.status(201).json({
      success: true,
      data: {
        ...apiKey,
        key // Only return the full key on creation
      },
      message: 'API key created successfully. Store this key securely - it won\'t be shown again.'
    });
  } catch (error: any) {
    next(new ApiError(500, error.message || 'Failed to create API key', 'CREATE_ERROR'));
  }
});

/**
 * GET /api/v1/api-keys
 * List all API keys for the authenticated user
 */
router.get('/', async (req: AuthenticatedRequest, res, next) => {
  try {
    // Demo mode check
    if (!process.env.SUPABASE_URL || req.userId === 'demo-user') {
      return res.json({
        success: true,
        data: [
          {
            id: 'demo-key-1',
            name: 'Demo Key 1',
            key_prefix: 'sk_live_',
            permissions: ['*'],
            rate_limit: 100,
            usage_count: 42,
            last_used: new Date(Date.now() - 3600000),
            is_active: true,
            created_at: new Date(Date.now() - 86400000)
          }
        ]
      });
    }

    const db = DatabaseService.getInstance();
    const apiKeys = await db.listApiKeys(req.userId!);

    // Remove sensitive data
    const sanitizedKeys = apiKeys.map(key => ({
      id: key.id,
      name: key.name,
      key_prefix: key.key_prefix,
      permissions: key.permissions,
      rate_limit: key.rate_limit,
      usage_count: key.usage_count,
      last_used: key.last_used,
      expires_at: key.expires_at,
      is_active: key.is_active,
      created_at: key.created_at
    }));

    res.json({
      success: true,
      data: sanitizedKeys
    });
  } catch (error: any) {
    next(new ApiError(500, 'Failed to list API keys', 'LIST_ERROR'));
  }
});

/**
 * DELETE /api/v1/api-keys/:id
 * Revoke an API key
 */
router.delete('/:id', async (req: AuthenticatedRequest, res, next) => {
  try {
    const keyId = req.params.id;

    // Demo mode check
    if (!process.env.SUPABASE_URL || req.userId === 'demo-user') {
      return res.json({
        success: true,
        message: 'Demo API key revoked (not persisted)'
      });
    }

    const db = DatabaseService.getInstance();
    await db.revokeApiKey(keyId, req.userId!);

    // Track event
    await db.trackEvent({
      user_id: req.userId!,
      event_type: 'api_key_revoked',
      metrics: { key_id: keyId }
    });

    res.json({
      success: true,
      message: 'API key revoked successfully'
    });
  } catch (error: any) {
    next(new ApiError(500, 'Failed to revoke API key', 'REVOKE_ERROR'));
  }
});

/**
 * GET /api/v1/api-keys/:id/usage
 * Get usage statistics for an API key
 */
router.get('/:id/usage', async (req: AuthenticatedRequest, res, next) => {
  try {
    const keyId = req.params.id;
    const period = req.query.period as string || '7 days';

    // Demo mode check
    if (!process.env.SUPABASE_URL || req.userId === 'demo-user') {
      return res.json({
        success: true,
        data: {
          total_requests: 1234,
          successful_requests: 1200,
          failed_requests: 34,
          rate_limit_hits: 2,
          avg_response_time_ms: 145,
          requests_by_endpoint: {
            '/api/v1/submissions': 800,
            '/api/v1/profiles': 300,
            '/api/v1/campaigns': 134
          },
          requests_by_day: [
            { date: '2024-01-01', count: 200 },
            { date: '2024-01-02', count: 180 },
            { date: '2024-01-03', count: 220 }
          ]
        }
      });
    }

    // TODO: Implement actual usage statistics query
    const db = DatabaseService.getInstance();

    res.json({
      success: true,
      data: {
        message: 'Usage statistics coming soon',
        key_id: keyId,
        period
      }
    });
  } catch (error: any) {
    next(new ApiError(500, 'Failed to get usage statistics', 'STATS_ERROR'));
  }
});

export default router;