# Research & Discoveries

## TikTok Explore Page Investigation

### URL Structure
- **Base URL**: https://www.tiktok.com/explore
- **Investigation Date**: 2026-02-01

### Page Structure Analysis

#### Current Understanding (2026-02-01)
- The explore page likely contains categories/trending topics
- Each category may have associated KOLs/influencers
- Need to investigate the page structure to identify:
  - Category list
  - KOL/influencer listings per category
  - Pagination mechanisms
  - Data extraction points

### Existing TikTok Scraper Capabilities

#### Already Implemented (browser-extension/src/content/tiktok/scrape.ts)
- **Profile Scraping**: ✅ Working
  - Username, displayName, bio, avatar
  - Stats: followers, following, likes, videoCount
  - Engagement metrics (engagement rate)
  - Playlists with URLs and counts

#### Data Schema (from database)
```sql
CREATE TABLE "public"."tiktok" (
    "id" integer PRIMARY KEY,
    "profile_pic" text,
    "username" text NOT NULL,
    "bio" text,
    "category" text[],                    -- Content categories
    "location" text,
    "total_followers" integer,
    "overall_engagement" numeric,
    "average_views" numeric,
    "total_videos" integer,
    "email" text,
    "link" text,
    "thumbnails" text[],
    "latest_video" text,
    "last_posted" date,
    "analytics_button" text,
    "total_likes" integer,
    "created_at" timestamp DEFAULT now(),
    "preview" text,
    "earnings" jsonb,
    "hash_tags" text[],
    "total_following" bigint,
    "likes_rate" double precision,
    "comments_rate" double precision,
    "shares_rate" double precision,
    "average_likes" bigint,
    "average_comments" bigint,
    "average_shares" bigint,
    "full_name" text,
    "updated_at" timestamp with time zone,
    "certified" boolean DEFAULT false
);
```

### Integration Points

#### Existing Extension Architecture
1. **Background Service Worker** (`src/background.ts`)
   - Polls API for tasks
   - Injects platform-specific content scripts
   - Manages tab lifecycle

2. **Task Queue** (`src/lib/task-queue.ts`)
   - Polls API for pending tasks
   - Executes tasks via callback
   - Handles retry logic

3. **API Client** (`src/lib/api-client.ts`)
   - pollTasks()
   - startTask()
   - submitResult()
   - reportFailure()

4. **TikTok Scraper** (`src/content/tiktok/scrape.ts`)
   - scrapeTikTokProfile() - Main function
   - extractProfileData() - Data extraction logic

## TikTok Explore Page Structure Discovery (2026-02-01)

### Page Layout
**URL**: https://www.tiktok.com/explore

**Category Buttons** (22 categories found):
1. All (default)
2. Singing & Dancing
3. Comedy
4. Sports
5. Anime & Comics
6. Relationship
7. Shows
8. Lipsync
9. Daily Life
10. Beauty Care
11. Games
12. Society
13. Outfit
14. Cars
15. Food
16. Animals
17. Family
18. Drama
19. Fitness & Health
20. Education
21. Technology

### Video Data Extractable from Explore Page

Each video card contains:
- **Creator Username**: `@username` (link to profile)
- **Video Title**: Description/hashtags
- **View Count**: e.g., "12.4M", "22.5M"
- **Creator Link**: Direct link to profile
- **Video Link**: Direct link to specific video

**Example KOLs discovered** (from "All" category):
- @calebrownn - 12.4M views on featured video
- @brookemonk_ - Multiple videos (11.3M, 3.1M)
- @nataliireynoldss - Multiple videos (1.7M, 3.2M)
- @layla_.mckenzie - 11.3M views
- @sani.mation - 6.5M views (Tyla's CHANEL dance)
- @misty.annn - 7.5M views
- @jillsta - 10.9M views
- @crashadams - Multiple videos (586K views on one)

### Key Findings

1. **No Authentication Required**: Explore page loads without login
2. **Infinite Scroll**: Page loads ~20 videos at a time, likely infinite scroll for more
3. **Category Filtering**: 21 content categories + "All" default
4. **Creator Profiles**: Each video links to creator's profile
5. **View Counts**: Publicly displayed for each video
6. **Cross-Category Creators**: Same creators appear across categories

### KOL List Extraction Strategy

**Method 1: Direct Explore Page Scraping**
- Extract all creators from each category
- Click through pagination/infinite scroll
- Collect usernames, view counts, video data
- **Advantage**: Broad discovery of trending creators
- **Challenge**: May get duplicates, need to deduplicate

**Method 2: Hybrid Approach (Recommended)**
1. Scrape explore page for trending creators
2. For each unique creator, navigate to profile
3. Use existing `scrapeTikTokProfile()` to get full profile data
4. **Advantage**: Complete profile data (followers, bio, stats, etc.)
5. **Integration**: Reuses existing scraper infrastructure

### Pagination Investigation Needed
- Need to test infinite scroll behavior
- Check if there's a maximum number of videos per category
- Determine if there's rate limiting on scrolling
- Test if different categories have different content volumes

### Browser DevTools MCP Capabilities
- Can navigate to pages
- Can take snapshots
- Can execute JavaScript
- Can click elements
- Can extract data from DOM
