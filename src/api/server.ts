import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { createServer } from 'http';
import { Server as SocketIOServer } from 'socket.io';
import dotenv from 'dotenv';
import path from 'path';

// Load environment variables
dotenv.config();

// Import existing services
import { SessionProfileManager } from '../services/session-profile-manager';
import { SubmissionOrchestrator } from '../services/submission-orchestrator';
import { CampaignManager } from '../services/campaign-manager';
import { ContentTemplateEngine } from '../services/content-template-engine';

// Import scraping services
import { adapterRegistry } from '../services/adapter-registry';
import { scrapingQueue } from '../services/scraping-queue';

// Import platform adapters
import { Hot100AIAdapter } from '../adapters/hot100ai-adapter';
import { ProductHuntAdapter } from '../adapters/producthunt-adapter';
import { TwitterAdapter } from '../adapters/twitter-adapter';
import { LinkedInAdapter } from '../adapters/linkedin-adapter';

// Import middleware
import { authenticate } from './middleware/auth.middleware';
import { errorHandler } from './middleware/errorHandler';

// Import routes
// Temporarily disable problematic imports
// import profileRoutes from './routes/profile.routes';
// import submissionRoutes from './routes/submission.routes';
// import campaignRoutes from './routes/campaign.routes';
// import apiKeyRoutes from './routes/apikey.routes';
import scrapingRoutes from './routes/scraping.routes';

// Initialize Express app
const app = express();
const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: {
    origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000'],
    credentials: true
  }
});

// Initialize services
let profileManager: SessionProfileManager;
let orchestrator: SubmissionOrchestrator;
let campaignManager: CampaignManager;
let templateEngine: ContentTemplateEngine;

async function initializeServices() {
  console.log('Initializing services...');

  // Initialize scraping infrastructure
  console.log('🔍 Discovering platform adapters...');
  await adapterRegistry.autoDiscover();
  console.log(`✅ Registered ${adapterRegistry.getPlatformIds().length} platform adapters`);

  // Initialize profile manager
  profileManager = new SessionProfileManager();
  await profileManager.initialize();

  // Initialize template engine
  templateEngine = new ContentTemplateEngine();

  // Initialize orchestrator
  orchestrator = new SubmissionOrchestrator(profileManager, {
    maxConcurrent: parseInt(process.env.MAX_CONCURRENT || '3'),
    retryDelay: 60000,
    maxRetries: 3
  });

  // Register platform adapters for submission orchestrator
  orchestrator.registerPlatform(new Hot100AIAdapter());
  orchestrator.registerPlatform(new ProductHuntAdapter());
  orchestrator.registerPlatform(new TwitterAdapter());
  orchestrator.registerPlatform(new LinkedInAdapter());

  // Initialize campaign manager
  campaignManager = new CampaignManager(orchestrator, templateEngine);

  console.log('Services initialized successfully');
}

// Export services for use in routes
export { profileManager, orchestrator, campaignManager, templateEngine, io, adapterRegistry, scrapingQueue };

// Middleware
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "'unsafe-eval'"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
}));
app.use(cors({
  origin: process.env.CORS_ORIGINS?.split(',') || ['http://localhost:3000'],
  credentials: true
}));
app.use(compression());
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Serve static files from project root (for admin page)
const projectRoot = path.resolve(__dirname, '../..');

app.use(express.static(projectRoot, {
  index: false,
  setHeaders: (res, filePath) => {
    // Add special headers for admin.html
    if (filePath.endsWith('admin.html')) {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    }
  }
}));

// Health check endpoint (no auth required)
app.get('/health', (_req, res) => {
  res.json({
    status: 'healthy',
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    environment: process.env.NODE_ENV || 'development',
    services: {
      profiles: !!profileManager,
      orchestrator: !!orchestrator,
      campaigns: !!campaignManager,
      scraping: {
        adapters: adapterRegistry.getPlatformIds().length,
        queueStats: scrapingQueue.getDebugInfo()
      }
    }
  });
});

// API info endpoint
app.get('/api', (_req, res) => {
  res.json({
    name: 'Automation API Service',
    version: '1.0.0',
    endpoints: {
      health: '/health',
      profiles: '/api/v1/profiles',
      submissions: '/api/v1/submissions',
      campaigns: '/api/v1/campaigns',
      apiKeys: '/api/v1/api-keys',
      scraping: '/api/v1/scraping'
    }
  });
});

// API Routes (with authentication)
const apiPrefix = '/api/v1';
// Temporarily disable problematic routes for testing
// app.use(`${apiPrefix}/profiles`, authenticate, profileRoutes);
// app.use(`${apiPrefix}/submissions`, authenticate, submissionRoutes);
// app.use(`${apiPrefix}/campaigns`, authenticate, campaignRoutes);
// app.use(`${apiPrefix}/api-keys`, authenticate, apiKeyRoutes);
app.use(`${apiPrefix}/scraping`, scrapingRoutes);

// WebSocket connection handling
io.on('connection', (socket) => {
  console.log('Client connected:', socket.id);

  socket.on('authenticate', async (apiKey) => {
    // For MVP, accept any API key
    if (apiKey) {
      socket.join(`user:${apiKey}`);
      socket.emit('authenticated', { success: true });
    } else {
      socket.emit('authenticated', { success: false });
      socket.disconnect();
    }
  });

  socket.on('subscribe-submission', (submissionId) => {
    socket.join(`submission:${submissionId}`);
    console.log(`Client ${socket.id} subscribed to submission ${submissionId}`);
  });

  socket.on('unsubscribe-submission', (submissionId) => {
    socket.leave(`submission:${submissionId}`);
  });

  socket.on('disconnect', () => {
    console.log('Client disconnected:', socket.id);
  });
});

// Error handling middleware (must be last)
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 4000;

async function startServer() {
  try {
    await initializeServices();

    httpServer.listen(PORT, () => {
      console.log(`
🚀 API Server is running!
🔊 Listening on port ${PORT}
🏥 Health check: http://localhost:${PORT}/health
📡 API Base: http://localhost:${PORT}/api/v1
🔌 WebSocket ready for connections
      `);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
}

// Start the server
startServer();

// Graceful shutdown
process.on('SIGTERM', () => {
  console.log('SIGTERM signal received: closing HTTP server');
  httpServer.close(() => {
    console.log('HTTP server closed');
    process.exit(0);
  });
});

export { app, httpServer };