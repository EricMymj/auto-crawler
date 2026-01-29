# Quick Start Implementation Guide

## 🚀 Day 1: API Boilerplate Setup

### Step 1: Create New Directory Structure
```bash
mkdir -p src/api/{routes,middleware,controllers,services}
mkdir -p src/workers
mkdir -p src/web/frontend
```

### Step 2: Install Core Dependencies
```bash
npm install express cors helmet compression dotenv
npm install bull redis ioredis
npm install jsonwebtoken bcryptjs
npm install express-rate-limit express-validator
npm install socket.io
npm install -D @types/express @types/cors @types/jsonwebtoken
```

### Step 3: Create Basic API Server

Create `src/api/server.ts`:
```typescript
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import compression from 'compression';
import { createServer } from 'http';
import { Server } from 'socket.io';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: process.env.FRONTEND_URL || 'http://localhost:3000',
    credentials: true
  }
});

// Middleware
app.use(helmet());
app.use(cors());
app.use(compression());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Health check
app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Routes (to be added)
// app.use('/api/auth', authRoutes);
// app.use('/api/profiles', profileRoutes);
// app.use('/api/campaigns', campaignRoutes);
// app.use('/api/submissions', submissionRoutes);

const PORT = process.env.PORT || 4000;
httpServer.listen(PORT, () => {
  console.log(`API Server running on port ${PORT}`);
});

export { app, io };
```

### Step 4: Create Queue System

Create `src/api/services/queue.service.ts`:
```typescript
import Queue from 'bull';
import Redis from 'ioredis';

const redisClient = new Redis({
  host: process.env.REDIS_HOST || 'localhost',
  port: parseInt(process.env.REDIS_PORT || '6379'),
  password: process.env.REDIS_PASSWORD,
});

export const submissionQueue = new Queue('submissions', {
  redis: redisClient as any,
  defaultJobOptions: {
    removeOnComplete: 100,
    removeOnFail: 100,
    attempts: 3,
    backoff: {
      type: 'exponential',
      delay: 2000,
    },
  },
});

export const profileQueue = new Queue('profiles', {
  redis: redisClient as any,
});

// Queue monitoring
submissionQueue.on('completed', (job, result) => {
  console.log(`Job ${job.id} completed:`, result);
});

submissionQueue.on('failed', (job, err) => {
  console.error(`Job ${job.id} failed:`, err);
});
```

### Step 5: Create Worker Process

Create `src/workers/submission.worker.ts`:
```typescript
import { Job } from 'bull';
import { submissionQueue } from '../api/services/queue.service';
import { SubmissionOrchestrator } from '../services/submission-orchestrator';
import { SessionProfileManager } from '../services/session-profile-manager';

// Initialize existing services
const profileManager = new SessionProfileManager();
const orchestrator = new SubmissionOrchestrator(profileManager);

// Process jobs
submissionQueue.process(async (job: Job) => {
  const { type, payload } = job.data;

  // Report progress
  await job.progress(10);

  try {
    switch (type) {
      case 'single-submission':
        const result = await orchestrator.submitSingle(
          payload.platformId,
          payload.profileId,
          payload.content
        );
        await job.progress(100);
        return result;

      case 'campaign':
        // Process campaign
        break;

      default:
        throw new Error(`Unknown job type: ${type}`);
    }
  } catch (error) {
    throw error;
  }
});

console.log('Worker started and listening for jobs...');
```

## 🔥 Day 2: Authentication & Basic Routes

### Create Auth Middleware
Create `src/api/middleware/auth.middleware.ts`:
```typescript
import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';

export interface AuthRequest extends Request {
  userId?: string;
  user?: any;
}

export const authenticate = (req: AuthRequest, res: Response, next: NextFunction) => {
  const token = req.headers.authorization?.replace('Bearer ', '');

  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET!) as any;
    req.userId = decoded.userId;
    next();
  } catch (error) {
    return res.status(401).json({ error: 'Invalid token' });
  }
};
```

### Create Profile Routes
Create `src/api/routes/profile.routes.ts`:
```typescript
import { Router } from 'express';
import { authenticate } from '../middleware/auth.middleware';
import { SessionProfileManager } from '../../services/session-profile-manager';

const router = Router();
const profileManager = new SessionProfileManager();

router.use(authenticate);

router.get('/', async (req, res) => {
  try {
    const profiles = await profileManager.listProfiles();
    res.json(profiles);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const profile = await profileManager.createProfile(req.body);
    res.status(201).json(profile);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

export default router;
```

## 🎨 Day 3: Frontend Setup (Next.js)

### Initialize Frontend
```bash
cd src/web
npx create-next-app@latest frontend --typescript --tailwind --app
cd frontend
npm install axios @tanstack/react-query zustand
npm install @radix-ui/react-dialog @radix-ui/react-select
npm install lucide-react
```

### Create API Client
Create `src/web/frontend/lib/api.ts`:
```typescript
import axios from 'axios';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api';

export const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export const profileApi = {
  list: () => api.get('/profiles'),
  create: (data: any) => api.post('/profiles', data),
  update: (id: string, data: any) => api.put(`/profiles/${id}`, data),
  delete: (id: string) => api.delete(`/profiles/${id}`),
};
```

### Create Dashboard Page
Create `src/web/frontend/app/dashboard/page.tsx`:
```typescript
'use client';

import { useQuery } from '@tanstack/react-query';
import { profileApi } from '@/lib/api';

export default function DashboardPage() {
  const { data: profiles, isLoading } = useQuery({
    queryKey: ['profiles'],
    queryFn: () => profileApi.list(),
  });

  if (isLoading) return <div>Loading...</div>;

  return (
    <div className="container mx-auto p-6">
      <h1 className="text-3xl font-bold mb-6">Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold">Total Profiles</h2>
          <p className="text-3xl font-bold">{profiles?.data?.length || 0}</p>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold">Active Campaigns</h2>
          <p className="text-3xl font-bold">0</p>
        </div>

        <div className="bg-white p-6 rounded-lg shadow">
          <h2 className="text-lg font-semibold">Submissions Today</h2>
          <p className="text-3xl font-bold">0</p>
        </div>
      </div>
    </div>
  );
}
```

## 🐳 Day 4: Docker Setup for Workers

### Create Docker Compose
Create `docker-compose.yml`:
```yaml
version: '3.8'

services:
  redis:
    image: redis:7-alpine
    ports:
      - "6379:6379"
    volumes:
      - redis_data:/data

  api:
    build: .
    ports:
      - "4000:4000"
    environment:
      - NODE_ENV=development
      - REDIS_HOST=redis
      - DATABASE_URL=${DATABASE_URL}
    depends_on:
      - redis
    command: npm run api:dev

  worker:
    build: .
    environment:
      - NODE_ENV=development
      - REDIS_HOST=redis
      - DATABASE_URL=${DATABASE_URL}
    depends_on:
      - redis
    command: npm run worker:dev
    deploy:
      replicas: 3

volumes:
  redis_data:
```

### Create Dockerfile
```dockerfile
FROM node:18-slim

# Install Playwright dependencies
RUN apt-get update && apt-get install -y \
    wget \
    ca-certificates \
    fonts-liberation \
    libappindicator3-1 \
    libasound2 \
    libatk-bridge2.0-0 \
    libatk1.0-0 \
    libc6 \
    libcairo2 \
    libcups2 \
    libdbus-1-3 \
    libexpat1 \
    libfontconfig1 \
    libgbm1 \
    libgcc1 \
    libglib2.0-0 \
    libgtk-3-0 \
    libnspr4 \
    libnss3 \
    libpango-1.0-0 \
    libpangocairo-1.0-0 \
    libstdc++6 \
    libx11-6 \
    libx11-xcb1 \
    libxcb1 \
    libxcomposite1 \
    libxcursor1 \
    libxdamage1 \
    libxext6 \
    libxfixes3 \
    libxi6 \
    libxrandr2 \
    libxrender1 \
    libxss1 \
    libxtst6 \
    lsb-release \
    xdg-utils

WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build
RUN npx playwright install chromium

CMD ["node", "dist/api/server.js"]
```

## 📝 Update Package.json Scripts

Add these scripts to your `package.json`:
```json
{
  "scripts": {
    "api:dev": "ts-node src/api/server.ts",
    "api:build": "tsc -p tsconfig.api.json",
    "api:start": "node dist/api/server.js",
    "worker:dev": "ts-node src/workers/submission.worker.ts",
    "worker:start": "node dist/workers/submission.worker.js",
    "frontend:dev": "cd src/web/frontend && npm run dev",
    "frontend:build": "cd src/web/frontend && npm run build",
    "dev": "concurrently \"npm run api:dev\" \"npm run worker:dev\" \"npm run frontend:dev\"",
    "docker:up": "docker-compose up -d",
    "docker:down": "docker-compose down",
    "docker:logs": "docker-compose logs -f"
  }
}
```

## 🚦 Testing the Setup

### 1. Start Redis
```bash
docker run -d -p 6379:6379 redis:7-alpine
```

### 2. Start API Server
```bash
npm run api:dev
```

### 3. Start Worker
```bash
npm run worker:dev
```

### 4. Start Frontend
```bash
npm run frontend:dev
```

### 5. Test API Health
```bash
curl http://localhost:4000/health
```

## 🎯 Next Steps

1. **Complete Auth System**: Implement full JWT authentication
2. **Migrate Routes**: Convert CLI commands to API endpoints
3. **Add WebSocket**: Real-time submission progress
4. **Create UI Components**: Build profile and campaign managers
5. **Deploy MVP**: Use Railway for API, Vercel for frontend
6. **Add Monitoring**: Sentry for errors, analytics for usage

## 🔗 Deployment Checklist

- [ ] Set up environment variables
- [ ] Configure CORS for production
- [ ] Set up SSL certificates
- [ ] Configure rate limiting
- [ ] Set up monitoring (Sentry/DataDog)
- [ ] Configure backup strategy
- [ ] Set up CI/CD pipeline
- [ ] Create staging environment
- [ ] Load testing
- [ ] Security audit