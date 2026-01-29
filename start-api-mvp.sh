#!/bin/bash

echo "🚀 Starting API Server (MVP Mode)..."
echo "📝 Note: Using in-memory queue (Redis not required for MVP)"
echo ""

# Set environment variables for MVP
export NODE_ENV=development
export PORT=4000
export MAX_CONCURRENT=3
export CORS_ORIGINS=http://localhost:3000

# Run the API server with ts-node (ignoring compilation errors)
npx ts-node --transpile-only src/api/server.ts