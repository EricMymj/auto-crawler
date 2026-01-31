# TikTok Explore Page KOL Scraper - Implementation Plan

## Project Overview
Create a system to scrape KOL (Key Opinion Leader) lists from TikTok's explore page categories and integrate with existing KOL profile data collection.

---

## Phase 1: Investigation & Research ✅ COMPLETE

**Status**: Completed 2026-02-01

**Findings**:
- Explored TikTok explore page structure
- Identified 21 content categories + "All" default
- Confirmed no authentication required
- Discovered video cards with creator links and view counts
- Validated integration with existing TikTok profile scraper

**Deliverables**:
- ✅ Page structure documented in findings.md
- ✅ Category list identified
- ✅ KOL extraction strategy defined

---

## Phase 2: Architecture Design

### 2.1 Create Explore Scraper Content Script

**File**: `browser-extension/src/content/tiktok/explore.ts`

**Functions to implement**:
```typescript
interface ExploreVideo {
  creatorUsername: string;
  creatorUrl: string;
  videoUrl: string;
  description: string;
  views: string;
  viewsNumeric: number;
  hashtags: string[];
}

interface ExploreCategory {
  name: string;
  videos: ExploreVideo[];
}

async function scrapeExploreCategory(category: string): Promise<ExploreResult> {
  // Extract all visible videos from current category page
  // Handle infinite scroll to get more videos
}

async function scrapeAllCategories(): Promise<Map<string, ExploreCategory>> {
  // Iterate through all 21 categories
  // Scrape each category
  // Return Map of category -> video data
}

function extractVideoCards(): ExploreVideo[] {
  // Parse video cards from DOM
  // Extract username, views, description
  // Parse hashtags from description
}
```

### 2.2 Update Background Service Worker

**File**: `browser-extension/src/background.ts`

**New functions to add**:
```typescript
// Platform script mapping
const scriptFiles: Record<string, string> = {
  tiktok: 'content/tiktok/scrape.js',
  hot100ai: 'content/hot100ai/scrape.js',
  producthunt: 'content/producthunt/scrape.js',
  // NEW: Add explore scraper
  tiktok_explore: 'content/tiktok/explore.js',
};

// NEW: Task executor for explore scraping
async function executeExploreScraping(task: ScrapingTask): Promise<any> {
  // Navigate to explore page
  // Select category (if specified)
  // Scroll to load more videos
  // Extract video cards
  // Return unique creator list
}
```

### 2.3 Update Task Types

**File**: `src/types/scraping.types.ts`

**Add new action types**:
```typescript
interface ScrapingTask {
  // ... existing fields
  action: 'scrape-list' | 'scrape-detail' | 'scrape-metrics' | 'scrape-explore' | 'scrape-explore-category';
  target: {
    url?: string;
    query?: string;
    filters?: {
      category?: string; // For explore scraping
      maxCreators?: number;
      maxVideosPerCreator?: number;
    };
  };
}
```

---

## Phase 3: Implementation

### 3.1 Create Explore Scraper Content Script

**Steps**:
1. Create `src/content/tiktok/explore.ts`
2. Implement `scrapeExplorePage()` function
3. Implement `extractVideoCards()` function
4. Implement `scrollToLoadMore()` function for infinite scroll
5. Add category button clicking logic
6. Extract and deduplicate creators
7. Register globally (no exports!)

### 3.2 Update Background Script

**Steps**:
1. Add explore scraper to `scriptFiles` mapping
2. Add platform URL pattern for explore page
3. Implement task routing for `scrape-explore` action
4. Handle category selection in task execution

### 3.3 Update Platform Registry

**File**: `src/lib/platform-registry.ts`

**Add new entry**:
```typescript
const tiktokExplorePlatform: PlatformScript = {
  platformId: 'tiktok_explore',
  platformName: 'TikTok Explore',
  urlPatterns: ['*://*.tiktok.com/explore*'],
  scrape: scrapeExplorePage,
};
```

### 3.4 Build & Test

**Steps**:
1. Build extension: `npm run build`
2. Load in Chrome
3. Test explore page scraping
4. Verify category navigation
5. Test infinite scroll
6. Test creator extraction

---

## Phase 4: Integration with Existing KOL Scraper

### 4.1 Two-Stage Scraping Flow

**Flow**:
```
1. User creates task: scrape-explore for category "Comedy"
   ↓
2. Extension navigates to explore page
   ↓
3. Selects "Comedy" category button
   ↓
4. Scrolls to load all videos (with limit)
   ↓
5. Extracts all unique creators from videos
   ↓
6. For each creator:
   a. Create sub-task: scrape-detail for profile
   b. Execute using existing TikTok profile scraper
   c. Store complete profile data
   ↓
7. Return aggregated results
```

### 4.2 Task Queue Enhancements

**Add to `src/lib/task-queue.ts`**:
- Batch processing for multiple creators
- Deduplication logic (Set of processed usernames)
- Progress tracking for category scraping

### 4.3 API Endpoints

**Add to `src/api/routes/scraping.routes.ts`**:
- `POST /api/v1/scraping/tiktok/explore` - Start explore scraping
- `GET /api/v1/scraping/tiktok/explore/categories` - List categories
- `POST /api/v1/scraping/tiktok/explore/creators` - Get discovered creators

---

## Phase 5: Data Storage

### 5.1 Update TikTok Table

**New columns to consider**:
```sql
ALTER TABLE "public"."tiktok" ADD COLUMN IF NOT EXISTS "discover_source" text;
ALTER TABLE "public"."tiktok" ADD COLUMN IF NOT EXISTS "trending_score" numeric;
ALTER TABLE "public"."public"."tiktok" ADD COLUMN IF NOT EXISTS "explore_categories" text[];
```

### 5.2 Create Explore Results Table (Optional)

```sql
CREATE TABLE "public"."tiktok_explore_results" (
    "id" serial PRIMARY KEY,
    "username" text NOT NULL,
    "category" text NOT NULL,
    "video_views" bigint,
    "video_count" integer DEFAULT 1,
    "discovered_at" timestamp DEFAULT now(),
    UNIQUE(username, category)
);
```

---

## Phase 6: Testing

### 6.1 Manual Testing with DevTools MCP

**Test Cases**:
1. Navigate to explore page
2. Test category button clicking
3. Test infinite scroll behavior
4. Test creator extraction
5. Test profile navigation
6. Test data extraction accuracy

### 6.2 Automated Testing

**Create**: `test-explore-scraper.js`

**Tests**:
- Category enumeration
- Creator extraction
- Deduplication
- Profile scraping integration
- API endpoints

---

## Phase 7: Deployment

### 7.1 Production Considerations

**Rate Limiting**:
- Delay between category scrapes
- Limit videos per category (default: 100)
- Limit creators per batch (default: 20)

**Data Quality**:
- Deduplicate creators across categories
- Validate usernames before profile scraping
- Store discover source (which category, which video)

**Performance**:
- Batch profile scraping (3-5 concurrent)
- Progressive results return
- Cancellation support

---

## Phase 8: Documentation

### 8.1 Update CLAUDE.md

Add sections for:
- TikTok explore scraping
- Category list
- KOL discovery workflow

### 8.2 Create Usage Guide

**File**: `TIKTOK_EXPLORE_SCRAPING_GUIDE.md`

Contents:
- How to trigger explore scraping
- Category descriptions
- Data interpretation
- Common issues

---

## Current Status

✅ **Phase 1**: Investigation Complete
🔄 **Next**: Phase 2 - Architecture Design

---

## Decisions Log

### Decision 1: Use Hybrid Approach (2026-02-01)
**Chosen**: Method 2 - Extract creators from explore, then scrape full profiles
**Rationale**:
- Leverages existing profile scraper
- Complete data (followers, bio, stats, playlists)
- No duplicate data in database
- Reuses proven infrastructure

### Decision 2: Infinite Scroll Strategy (2026-02-01)
**TBD**: Need to test
**Options**:
A. Scroll N times (simple, predictable)
B. Scroll until no new content (thorough, unpredictable time)
C. Scroll to specific video count (configurable)

### Decision 3: Category Processing Order (2026-02-01)
**TBD**: Need to decide
**Options**:
A. Sequential (one category at a time)
B. Parallel (multiple categories simultaneously)
C. User-specified categories

---

## Open Questions

1. How many videos does each category load? Need to test scrolling.
2. Is there a rate limit on category switching?
3. Should we scrape all categories or allow user selection?
4. How to handle creators who appear in multiple categories?
5. Should we track "trending score" based on video views?
