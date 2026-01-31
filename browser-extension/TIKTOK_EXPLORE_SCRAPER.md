# TikTok Explore Page Scraper - Usage Guide

## Overview

The TikTok Explore Page Scraper is a browser extension feature that discovers KOLs (Key Opinion Leaders) from TikTok's explore page categories. It extracts creator information from trending videos across 22 content categories.

## Features

- **Multi-Category Support**: Scrape from 22 different content categories
- **Infinite Scroll Handling**: Automatically scrolls to load more creators
- **Deduplication**: Removes duplicate creators across videos
- **Configurable Limits**: Control max scrolls and max creators
- **View Count Extraction**: Captures video view counts (e.g., "1.2M" → 1,200,000)
- **Hashtag Extraction**: Extracts hashtags from video descriptions

## Categories

The scraper supports the following 22 categories:

1. **All** (default) - Mixed content from all categories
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

## Usage

### Via API

Create a scraping task via the REST API:

```bash
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{
    "platformId": "tiktok-explore",
    "action": "scrape-list",
    "target": {
      "url": "https://www.tiktok.com/explore",
      "filters": {
        "category": "Comedy",
        "maxScrolls": 5,
        "maxCreators": 50
      }
    }
  }'
```

### Task Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `category` | string | "All" | Category to scrape (one of 22 categories) |
| `maxScrolls` | number | 5 | Maximum number of scroll operations |
| `maxCreators` | number | 50 | Maximum unique creators to extract |

### Response Format

```json
{
  "taskId": "task-123",
  "platformId": "tiktok-explore",
  "success": true,
  "data": {
    "items": [
      {
        "id": "tiktok-explore-@username-1234567890",
        "title": "@username - Video description...",
        "description": "Full video description with hashtags",
        "url": "https://www.tiktok.com/@username",
        "metadata": {
          "platform": "tiktok-explore",
          "creatorUsername": "@username",
          "videoUrl": "https://www.tiktok.com/@username/video/1234567890",
          "views": "1.2M",
          "viewsNumeric": 1200000,
          "hashtags": ["funny", "comedy", "fyp"],
          "category": "Comedy",
          "scrapedAt": "2026-02-01T12:00:00.000Z"
        }
      }
    ],
    "pageInfo": {
      "currentPage": 1,
      "totalPages": 1,
      "hasNextPage": false
    },
    "summary": {
      "category": "Comedy",
      "totalVideos": 23,
      "uniqueCreatorCount": 23,
      "creators": ["@creator1", "@creator2", "@creator3"]
    }
  }
}
```

## Integration with Profile Scraper

The explore scraper is designed to work with the existing TikTok profile scraper in a two-stage flow:

### Stage 1: Discover Creators

Use the explore scraper to get a list of trending creators:

```javascript
const exploreTask = {
  platformId: 'tiktok-explore',
  action: 'scrape-list',
  target: {
    url: 'https://www.tiktok.com/explore',
    filters: {
      category: 'Comedy',
      maxCreators: 20
    }
  }
};

const exploreResult = await createTask(exploreTask);
const creators = exploreResult.summary.creators;
// creators = ["@funnysleepycat", "@janeinsane_", "@collinskey", ...]
```

### Stage 2: Scrape Full Profiles

For each discovered creator, create a profile scraping task:

```javascript
for (const creator of creators) {
  const profileTask = {
    platformId: 'tiktok',
    action: 'scrape-detail',
    target: {
      url: `https://www.tiktok.com/${creator}`
    }
  };

  await createTask(profileTask);
}
```

This two-stage approach ensures you get complete profile data:
- Followers, following, likes
- Bio and profile picture
- Verified status
- Playlists
- Engagement metrics

## Technical Details

### Scraper Registration

The explore scraper is registered as:
```javascript
window.__tiktok_explore_scraper__
```

### Platform ID

- **Platform ID**: `tiktok-explore`
- **URL Pattern**: `*://*.tiktok.com/explore*`
- **Timeout**: 30 seconds

### File Structure

```
browser-extension/
├── src/
│   └── content/
│       └── tiktok/
│           ├── scrape.ts      # Profile scraper (existing)
│           └── explore.ts     # Explore scraper (new)
├── dist/
│   └── content/
│       └── tiktok/
│           ├── scrape.js
│           └── explore.js     # Compiled explore scraper
└── test-explore-scraper.js    # Test suite
```

## Troubleshooting

### Scraper Not Loading

If the scraper is not registered:

1. Check browser console for errors
2. Verify extension is loaded: `chrome://extensions`
3. Reload the explore page
4. Check if `dist/content/tiktok/explore.js` exists

### No Videos Extracted

If no videos are being extracted:

1. Check if page is fully loaded (wait for lazy loading)
2. Verify selector: `document.querySelectorAll('[data-e2e="explore-item"]')`
3. Try different category (some may have less content)
4. Check network connection

### Category Button Not Clicking

If category navigation fails:

1. Verify category name matches exactly (case-sensitive)
2. Check if button exists in DOM
3. Wait for page to fully load before clicking
4. Try manual click to verify button works

## Testing

Run the test suite:

```bash
cd browser-extension
node test-explore-scraper.js
```

Manual testing with DevTools:

```javascript
// Check video cards
document.querySelectorAll('[data-e2e="explore-item"]')

// Check categories
Array.from(document.querySelectorAll('button'))
  .filter(b => ['All', 'Comedy', 'Sports'].includes(b.textContent))

// Test extraction
Array.from(document.querySelectorAll('[data-e2e="explore-item"]'))
  .slice(0, 5)
  .map(el => {
    const link = el.querySelector('a[href*="/@"]');
    return link ? link.href.match(/\/@([^/]+)/)[1] : null;
  })
```

## Performance

Typical performance metrics:

- **Page Load**: 2-5 seconds
- **Category Switch**: 1-2 seconds
- **Per Scroll**: 1.5 seconds (load + extract)
- **20 Creators**: ~10-15 seconds (1-2 scrolls)
- **50 Creators**: ~20-30 seconds (3-5 scrolls)

## Rate Limiting

TikTok may rate limit aggressive scraping. Recommended settings:

- **Max Scrolls**: 5 (load ~100 videos)
- **Max Creators**: 50 (per task)
- **Delay Between Categories**: 10-30 seconds

## Data Quality

### Deduplication

Creators are automatically deduplicated using a Set data structure. If the same creator appears in multiple videos, only one entry is returned.

### View Count Parsing

View counts are converted to numeric values:
- `1.2K` → 1,200
- `1.2M` → 1,200,000
- `1.2B` → 1,200,000,000

### Hashtag Extraction

Hashtags are extracted from video descriptions:
- Input: `"Check this out #funny #comedy #fyp"`
- Output: `["funny", "comedy", "fyp"]`

## Future Enhancements

Potential improvements:

1. **Multi-Category Batch Scrape**: Scrape all categories in one task
2. **Trending Score**: Calculate trending score from view counts
3. **Cross-Category Analysis**: Track creators appearing in multiple categories
4. **Historical Tracking**: Monitor creator popularity over time
5. **Auto-Profile Scraping**: Automatically trigger profile scraping for discovered creators

## Contributing

When modifying the explore scraper:

1. Update `src/content/tiktok/explore.ts`
2. Rebuild: `npm run build`
3. Test with `test-explore-scraper.js`
4. Update this documentation

## License

Part of the auto-crawler browser extension project.
