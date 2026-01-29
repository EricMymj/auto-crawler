import { Request, Response, NextFunction } from 'express';
import { DatabaseService } from '../services/database.service';

export interface AuthenticatedRequest extends Request {
  apiKey?: string;
  userId?: string;
  apiKeyId?: string;
  rateLimit?: {
    limit: number;
    remaining: number;
  };
}

export const authenticate = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const apiKey = req.headers['x-api-key'] as string;
  const startTime = Date.now();

  if (!apiKey) {
    return res.status(401).json({
      success: false,
      error: 'API key required'
    });
  }

  // For demo/MVP mode: accept any key starting with 'sk_' without database check
  if (process.env.DEMO_MODE === 'true' || !process.env.SUPABASE_URL) {
    if (!apiKey.startsWith('sk_')) {
      return res.status(401).json({
        success: false,
        error: 'Invalid API key format'
      });
    }

    req.apiKey = apiKey;
    req.userId = 'demo-user';
    req.apiKeyId = 'demo-key-id';
    req.rateLimit = {
      limit: 100,
      remaining: 100
    };

    return next();
  }

  try {
    const db = DatabaseService.getInstance();

    // Validate API key
    const validKey = await db.validateApiKey(apiKey);

    if (!validKey) {
      // Track failed attempt
      await db.trackApiUsage({
        api_key_id: 'unknown',
        endpoint: req.path,
        method: req.method,
        status_code: 401,
        response_time_ms: Date.now() - startTime,
        ip_address: req.ip,
        user_agent: req.headers['user-agent']
      });

      return res.status(401).json({
        success: false,
        error: 'Invalid or expired API key'
      });
    }

    // Check rate limit
    const rateLimit = await db.checkRateLimit(validKey.id);

    if (!rateLimit.allowed) {
      // Track rate limited request
      await db.trackApiUsage({
        api_key_id: validKey.id,
        endpoint: req.path,
        method: req.method,
        status_code: 429,
        response_time_ms: Date.now() - startTime,
        ip_address: req.ip,
        user_agent: req.headers['user-agent']
      });

      return res.status(429).json({
        success: false,
        error: 'Rate limit exceeded',
        rateLimit: {
          limit: validKey.rate_limit,
          remaining: 0,
          resetAt: new Date(Date.now() + 60000).toISOString()
        }
      });
    }

    // Add user context to request
    req.apiKey = apiKey;
    req.userId = validKey.user_id;
    req.apiKeyId = validKey.id;
    req.rateLimit = {
      limit: validKey.rate_limit,
      remaining: rateLimit.remaining
    };

    // Set rate limit headers
    res.setHeader('X-RateLimit-Limit', validKey.rate_limit.toString());
    res.setHeader('X-RateLimit-Remaining', rateLimit.remaining.toString());
    res.setHeader('X-RateLimit-Reset', new Date(Date.now() + 60000).toISOString());

    // Track successful authentication on response
    const originalSend = res.send;
    res.send = function(data: any) {
      db.trackApiUsage({
        api_key_id: validKey.id,
        endpoint: req.path,
        method: req.method,
        status_code: res.statusCode,
        response_time_ms: Date.now() - startTime,
        ip_address: req.ip,
        user_agent: req.headers['user-agent'],
        request_body_size: JSON.stringify(req.body || {}).length,
        response_body_size: typeof data === 'string' ? data.length : JSON.stringify(data).length
      }).catch(err => console.error('Failed to track API usage:', err));

      return originalSend.call(this, data);
    };

    next();
  } catch (error) {
    console.error('Authentication error:', error);

    // Fall back to demo mode if database is unavailable
    if (apiKey.startsWith('sk_')) {
      req.apiKey = apiKey;
      req.userId = 'demo-user';
      req.apiKeyId = 'demo-key-id';
      req.rateLimit = {
        limit: 100,
        remaining: 100
      };
      return next();
    }

    return res.status(500).json({
      success: false,
      error: 'Authentication service unavailable'
    });
  }
};

// Optional: Middleware for endpoints that don't require authentication
export const optionalAuth = async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
  const apiKey = req.headers['x-api-key'] as string;

  if (apiKey) {
    return authenticate(req, res, next);
  }

  // No API key provided, continue without authentication
  req.userId = undefined;
  req.apiKeyId = undefined;
  next();
};