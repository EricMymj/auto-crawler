#!/bin/bash

# Run Supabase Migrations Script
# This script runs the database migrations for the API service

echo "🚀 Running Supabase Migrations..."
echo "================================"

# Check if .env file exists
if [ ! -f .env ]; then
    echo "❌ Error: .env file not found"
    echo "Please create .env file with SUPABASE_URL and SUPABASE_SERVICE_KEY"
    exit 1
fi

# Load environment variables
source .env

# Check required variables
if [ -z "$SUPABASE_URL" ] || [ -z "$SUPABASE_SERVICE_KEY" ]; then
    echo "❌ Error: Required environment variables not set"
    echo "Please ensure SUPABASE_URL and SUPABASE_SERVICE_KEY are in .env"
    exit 1
fi

# Extract project ID from SUPABASE_URL
PROJECT_ID=$(echo $SUPABASE_URL | sed -n 's|https://\([^.]*\)\.supabase\.co.*|\1|p')

if [ -z "$PROJECT_ID" ]; then
    echo "❌ Error: Could not extract project ID from SUPABASE_URL"
    exit 1
fi

echo "📝 Project ID: $PROJECT_ID"
echo ""

# Check if migrations directory exists
if [ ! -d "supabase/migrations" ]; then
    echo "❌ Error: supabase/migrations directory not found"
    exit 1
fi

# Function to run SQL via Supabase REST API
run_sql() {
    local sql="$1"
    local description="$2"

    echo "⚡ Running: $description"

    response=$(curl -s -X POST \
        "${SUPABASE_URL}/rest/v1/rpc" \
        -H "apikey: ${SUPABASE_SERVICE_KEY}" \
        -H "Authorization: Bearer ${SUPABASE_SERVICE_KEY}" \
        -H "Content-Type: application/json" \
        -d "{\"query\": \"${sql}\"}")

    if [ $? -eq 0 ]; then
        echo "✅ Success: $description"
    else
        echo "❌ Failed: $description"
        echo "$response"
    fi
    echo ""
}

# Alternative: Use psql if available
if command -v psql &> /dev/null; then
    echo "🔧 Using psql to run migrations..."

    # Parse database connection from SUPABASE_URL
    DB_HOST=$(echo $SUPABASE_URL | sed -n 's|https://\([^.]*\)\.supabase\.co.*|db.\1.supabase.co|p')
    DB_NAME="postgres"
    DB_USER="postgres"

    # Run migrations
    for migration in supabase/migrations/*.sql; do
        if [ -f "$migration" ]; then
            filename=$(basename "$migration")
            echo "📄 Running migration: $filename"

            PGPASSWORD=$SUPABASE_SERVICE_KEY psql \
                -h $DB_HOST \
                -p 5432 \
                -U $DB_USER \
                -d $DB_NAME \
                -f "$migration"

            if [ $? -eq 0 ]; then
                echo "✅ Completed: $filename"
            else
                echo "❌ Failed: $filename"
            fi
            echo ""
        fi
    done
else
    echo "⚠️  psql not found. Please install PostgreSQL client tools."
    echo ""
    echo "You can install it with:"
    echo "  - macOS: brew install postgresql"
    echo "  - Ubuntu/Debian: sudo apt-get install postgresql-client"
    echo "  - CentOS/RHEL: sudo yum install postgresql"
    echo ""
    echo "Alternatively, you can run the migrations manually via Supabase dashboard:"
    echo "1. Go to https://app.supabase.com/project/$PROJECT_ID/sql"
    echo "2. Copy and paste the SQL from supabase/migrations/*.sql files"
    echo "3. Execute each migration in order"
fi

echo "================================"
echo "✨ Migration process complete!"
echo ""
echo "Next steps:"
echo "1. Verify tables were created in Supabase dashboard"
echo "2. Create your first API key using the API"
echo "3. Test the endpoints with the new API key"