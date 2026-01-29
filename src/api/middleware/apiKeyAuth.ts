import { Request, Response, NextFunction } from 'express';

export interface AuthenticatedRequest extends Request {
  apiKey?: string;
  userId?: string;
  permissions?: string[];
}

// Simple API key authentication for MVP
// In production, this would validate against a database
export const apiKeyAuth = async (
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
) => {
  const apiKey = (req.headers['x-api-key'] as string) || (req.query.api_key as string);

  if (!apiKey) {
    return res.status(401).json({
      error: 'API key required',
      code: 'MISSING_API_KEY'
    });
  }

  // For MVP, accept any API key that starts with "sk_"
  // In production, validate against database
  if (!apiKey.startsWith('sk_')) {
    return res.status(401).json({
      error: 'Invalid API key format',
      code: 'INVALID_API_KEY'
    });
  }

  // Set request properties
  req.apiKey = apiKey;
  req.userId = 'mvp-user'; // In production, look up user from API key
  req.permissions = ['*']; // For MVP, grant all permissions

  next();
};