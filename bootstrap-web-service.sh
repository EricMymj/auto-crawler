#!/bin/bash

# Bootstrap Web Service Script
# This script creates the initial structure for transforming the CLI tool into a web service

echo "🚀 Starting Web Service Bootstrap..."

# Create directory structure
echo "📁 Creating directory structure..."
mkdir -p src/api/{routes,middleware,controllers,services}
mkdir -p src/workers
mkdir -p src/web
mkdir -p src/shared/types
mkdir -p tests/{api,workers,integration}

# Install dependencies
echo "📦 Installing new dependencies..."
npm install --save \
  express \
  cors \
  helmet \
  compression \
  dotenv \
  jsonwebtoken \
  bcryptjs \
  express-rate-limit \
  express-validator \
  bull \
  ioredis \
  socket.io \
  @sentry/node \
  winston

npm install --save-dev \
  @types/express \
  @types/cors \
  @types/compression \
  @types/jsonwebtoken \
  @types/bcryptjs \
  @types/bull \
  concurrently \
  nodemon

# Create environment template
echo "🔐 Creating environment template..."
cat << 'EOF' > .env.web
# API Configuration
NODE_ENV=development
PORT=4000
API_URL=http://localhost:4000

# Frontend Configuration
FRONTEND_URL=http://localhost:3000

# Database (existing Supabase)
DATABASE_URL=your_existing_supabase_url
SUPABASE_URL=your_existing_supabase_url
SUPABASE_ANON_KEY=your_existing_anon_key
SUPABASE_SERVICE_KEY=your_existing_service_key

# Redis Configuration
REDIS_HOST=localhost
REDIS_PORT=6379
REDIS_PASSWORD=

# JWT Configuration
JWT_SECRET=your_jwt_secret_here_change_in_production
JWT_EXPIRE=7d
REFRESH_TOKEN_SECRET=your_refresh_secret_here_change_in_production
REFRESH_TOKEN_EXPIRE=30d

# Rate Limiting
RATE_LIMIT_WINDOW_MS=900000
RATE_LIMIT_MAX_REQUESTS=100

# Worker Configuration
MAX_WORKERS=3
WORKER_CONCURRENCY=5
JOB_TIMEOUT_MS=300000

# Monitoring
SENTRY_DSN=
LOG_LEVEL=info

# Payment (optional)
STRIPE_SECRET_KEY=
STRIPE_WEBHOOK_SECRET=
EOF

# Create basic API server
echo "🖥️  Creating API server..."
cat << 'EOF' > src/api/server.ts
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';
import { rateLimiter } from './middleware/rateLimiter';
import { errorHandler } from './middleware/errorHandler';

// Load environment variables
dotenv.config({ path: '.env.web' });

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true
  }
});

// Global middleware
app.use(helmet());
app.use(cors({
  origin: process.env.FRONTEND_URL || 'http://localhost:3000',
  credentials: true
}));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(rateLimiter);

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV
  });
});

// API routes (to be implemented)
app.get('/api', (req, res) => {
  res.json({
    message: 'Web Service API',
    version: '1.0.0',
    endpoints: [
      '/api/auth',
      '/api/profiles',
      '/api/campaigns',
      '/api/submissions'
    ]
  });
});

// Error handling
app.use(errorHandler);

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });

  socket.on('subscribe-job', (jobId) => {
    socket.join(`job-${jobId}`);
  });

  socket.on('unsubscribe-job', (jobId) => {
    socket.leave(`job-${jobId}`);
  });
});

// Start server
const PORT = process.env.PORT || 4000;
httpServer.listen(PORT, () => {
  console.log(`
    🚀 Server is running!
    🔊 Listening on port ${PORT}
    📱 Frontend URL: ${process.env.FRONTEND_URL}
    🏥 Health check: http://localhost:${PORT}/health
    📡 API Base: http://localhost:${PORT}/api
    🔌 WebSocket ready for connections
  `);
});

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  httpServer.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});

export { app, io, httpServer };
EOF

# Create rate limiter middleware
echo "🚦 Creating rate limiter..."
cat << 'EOF' > src/api/middleware/rateLimiter.ts
import rateLimit from 'express-rate-limit';

export const rateLimiter = rateLimit({
  windowMs: parseInt(process.env.RATE_LIMIT_WINDOW_MS || '900000'),
  max: parseInt(process.env.RATE_LIMIT_MAX_REQUESTS || '100'),
  message: 'Too many requests from this IP, please try again later.',
  standardHeaders: true,
  legacyHeaders: false,
});

export const strictRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute
  max: 5,
  message: 'Too many attempts, please try again later.',
});
EOF

# Create error handler middleware
echo "❌ Creating error handler..."
cat << 'EOF' > src/api/middleware/errorHandler.ts
import { Request, Response, NextFunction } from 'express';

export class ApiError extends Error {
  constructor(
    public statusCode: number,
    public message: string,
    public isOperational = true
  ) {
    super(message);
    Object.setPrototypeOf(this, ApiError.prototype);
  }
}

export const errorHandler = (
  err: Error | ApiError,
  req: Request,
  res: Response,
  next: NextFunction
) => {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      error: err.message,
      status: err.statusCode,
    });
  }

  console.error('Unhandled error:', err);
  return res.status(500).json({
    error: 'Internal server error',
    status: 500,
  });
};
EOF

# Create basic worker
echo "👷 Creating worker template..."
cat << 'EOF' > src/workers/index.ts
import dotenv from 'dotenv';
import { submissionWorker } from './submission.worker';

dotenv.config({ path: '.env.web' });

console.log('🚀 Starting worker processes...');

// Start workers
submissionWorker.start();

// Graceful shutdown
process.on('SIGTERM', async () => {
  console.log('SIGTERM received, shutting down workers...');
  await submissionWorker.close();
  process.exit(0);
});

process.on('SIGINT', async () => {
  console.log('SIGINT received, shutting down workers...');
  await submissionWorker.close();
  process.exit(0);
});
EOF

# Update tsconfig for API
echo "📝 Creating API TypeScript config..."
cat << 'EOF' > tsconfig.api.json
{
  "extends": "./tsconfig.json",
  "compilerOptions": {
    "outDir": "./dist/api",
    "rootDir": "./src",
    "types": ["node", "express"]
  },
  "include": [
    "src/api/**/*",
    "src/workers/**/*",
    "src/shared/**/*"
  ],
  "exclude": [
    "src/web/**/*",
    "browser-extension/**/*"
  ]
}
EOF

# Create development script
echo "🔧 Creating development script..."
cat << 'EOF' > dev.sh
#!/bin/bash

# Development startup script
echo "🚀 Starting development environment..."

# Check if Redis is running
if ! command -v redis-cli &> /dev/null; then
    echo "⚠️  Redis is not installed. Please install Redis first."
    echo "   For Mac: brew install redis"
    echo "   For Ubuntu: sudo apt-get install redis-server"
    exit 1
fi

# Start Redis if not running
if ! pgrep -x redis-server > /dev/null; then
    echo "Starting Redis..."
    redis-server --daemonize yes
fi

# Install dependencies if needed
if [ ! -d "node_modules" ]; then
    echo "Installing dependencies..."
    npm install
fi

# Start services
echo "Starting API server and workers..."
npx concurrently -n "API,WORKER" -c "blue,green" \
    "npx nodemon --watch src/api --watch src/shared -e ts --exec 'ts-node' src/api/server.ts" \
    "npx nodemon --watch src/workers --watch src/shared -e ts --exec 'ts-node' src/workers/index.ts"
EOF

chmod +x dev.sh

# Create API documentation template
echo "📚 Creating API documentation..."
cat << 'EOF' > API_DOCUMENTATION.md
# Web Service API Documentation

## Base URL
- Development: `http://localhost:4000/api`
- Production: `https://api.yourdomain.com`

## Authentication
All authenticated endpoints require a Bearer token in the Authorization header:
```
Authorization: Bearer <token>
```

## Endpoints

### Health Check
```http
GET /health
```

### Authentication
```http
POST /api/auth/register
POST /api/auth/login
POST /api/auth/refresh
POST /api/auth/logout
```

### Profiles
```http
GET    /api/profiles
GET    /api/profiles/:id
POST   /api/profiles
PUT    /api/profiles/:id
DELETE /api/profiles/:id
```

### Campaigns
```http
GET    /api/campaigns
GET    /api/campaigns/:id
POST   /api/campaigns
PUT    /api/campaigns/:id
DELETE /api/campaigns/:id
POST   /api/campaigns/:id/start
POST   /api/campaigns/:id/pause
```

### Submissions
```http
GET    /api/submissions
GET    /api/submissions/:id
POST   /api/submissions
GET    /api/submissions/:id/logs
POST   /api/submissions/:id/retry
```

## WebSocket Events

### Client -> Server
- `subscribe-job`: Subscribe to job updates
- `unsubscribe-job`: Unsubscribe from job updates

### Server -> Client
- `job-progress`: Job progress update
- `job-completed`: Job completed successfully
- `job-failed`: Job failed with error
EOF

echo "✅ Bootstrap complete!"
echo ""
echo "Next steps:"
echo "1. Copy .env.web to .env and configure your settings"
echo "2. Start Redis: redis-server"
echo "3. Run development environment: ./dev.sh"
echo "4. Visit http://localhost:4000/health to verify the API is running"
echo ""
echo "📖 Check these files for more information:"
echo "   - WEB_SERVICE_TRANSFORMATION_PLAN.md (Complete plan)"
echo "   - QUICK_START_IMPLEMENTATION.md (Implementation guide)"
echo "   - API_DOCUMENTATION.md (API reference)"