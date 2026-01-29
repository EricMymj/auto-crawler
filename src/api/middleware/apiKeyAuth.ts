/**
 * API Key Authentication Middleware
 * Simple API key validation for scraping API
 */

import { Request, Response, NextFunction } from 'express';

/**
 * Extend Express Request type to include apiKey
 */
declare global {
  namespace Express {
    interface Request {
      apiKey?: string;
    }
  }
}

/**
 * Validate API Key middleware
 * Checks for X-API-Key header and validates format
 */
export async function validateApiKey(
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> {
  const apiKey = req.headers['x-api-key'];

  // Check if API key exists
  if (!apiKey || typeof apiKey !== 'string') {
    res.status(401).json({
      error: 'API key required',
      message: 'Please provide X-API-Key header'
    });
    return;
  }

  // Basic validation for MVP
  // In production, check against database or secure store
  if (!isValidApiKeyFormat(apiKey)) {
    res.status(401).json({
      error: 'Invalid API key',
      message: 'API key must start with "sk-" and be at least 20 characters'
    });
    return;
  }

  // Store API key on request for use in route handlers
  req.apiKey = apiKey;
  next();
}

/**
 * Check if API key format is valid
 * For MVP: must start with "sk-" and be at least 20 characters
 */
function isValidApiKeyFormat(apiKey: string): boolean {
  // Must start with "sk-"
  if (!apiKey.startsWith('sk-')) {
    return false;
  }

  // Must be at least 20 characters total
  if (apiKey.length < 20) {
    return false;
  }

  // Must contain alphanumeric characters and hyphens only
  const validPattern = /^sk-[a-zA-Z0-9_-]+$/;
  return validPattern.test(apiKey);
}

/**
 * Optional: Validate API key against allowed keys
 * For production use with a key database
 */
export function validateApiKeyAgainstList(allowedKeys: string[]) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const apiKey = req.headers['x-api-key'];

    if (!apiKey || typeof apiKey !== 'string') {
      res.status(401).json({
        error: 'API key required',
        message: 'Please provide X-API-Key header'
      });
      return;
    }

    if (!allowedKeys.includes(apiKey)) {
      res.status(403).json({
        error: 'Forbidden',
        message: 'Invalid API key'
      });
      return;
    }

    req.apiKey = apiKey;
    next();
  };
}

/**
 * Generate a new API key
 * Utility function for creating API keys
 */
export function generateApiKey(prefix: string = 'sk'): string {
  const timestamp = Date.now().toString(36);
  const random = Math.random().toString(36).substring(2, 15);
  return `${prefix}-${timestamp}${random}`;
}

/**
 * Hash an API key for storage
 * In production, hash keys before storing in database
 */
export async function hashApiKey(apiKey: string): Promise<string> {
  const crypto = await import('crypto');
  return crypto.createHash('sha256').update(apiKey).digest('hex');
}

/**
 * Verify API key against hash
 */
export async function verifyApiKey(
  apiKey: string,
  hashedKey: string
): Promise<boolean> {
  const hash = await hashApiKey(apiKey);
  return hash === hashedKey;
}
