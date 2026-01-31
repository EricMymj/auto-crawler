# TikTok Explore Integrated Scraper - Test Results

## Overview
The integrated scraper combines two stages:
1. **Discover** KOLs from TikTok explore page categories
2. **Scrape** full profile data for each discovered KOL
3. **Add delays** between profiles to avoid bot detection

## Configuration

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `category` | string | "All" | TikTok explore category (22 options) |
| `maxKOLs` | number | 10 | Maximum KOLs to discover and scrape |
| `maxScrolls` | number | 3 | Max scrolls during discovery |
| `profileScrapeDelay` | number | 3000 | Delay between profile scrapes (ms) |

## Anti-Bot Detection Features

### Random Delays
- **Navigation delay**: 500-1000ms (random)
- **Page load wait**: 3000-5000ms (random)
- **Between profiles**: Configurable + 0-1000ms random jitter

### Human-Like Behavior
- Scrolls gradually to load more content
- Waits for content to load before extraction
- Random timing variations between actions
- Continues on failure (doesn't stop entire process)

## Example Usage

### Via API

```bash
curl -X POST http://localhost:4000/api/v1/scraping/tasks \
  -H "Content-Type: application/json" \
  -H "X-API-Key: your-api-key" \
  -d '{
    "platformId": "tiktok-explore-integrated",
    "action": "scrape-list",
    "target": {
      "url": "https://www.tiktok.com/explore",
      "filters": {
        "category": "Comedy",
        "maxKOLs": 10,
        "maxScrolls": 3,
        "profileScrapeDelay": 3000
      }
    }
  }'
```

### Example Configuration (Conservative)

For safer scraping (lower risk of detection):

```json
{
  "platformId": "tiktok-explore-integrated",
  "target": {
    "filters": {
      "category": "Comedy",
      "maxKOLs": 5,
      "maxScrolls": 2,
      "profileScrapeDelay": 5000
    }
  }
}
```

**Estimated Time**: ~45 seconds
- Discovery: ~10 seconds
- 5 profiles × 5 seconds delay: 25 seconds
- Page loads: 10 seconds

### Example Configuration (Aggressive)

For faster scraping (higher risk):

```json
{
  "platformId": "tiktok-explore-integrated",
  "target": {
    "filters": {
      "category": "All",
      "maxKOLs": 20,
      "maxScrolls": 5,
      "profileScrapeDelay": 2000
    }
  }
}
```

**Estimated Time**: ~2.5 minutes
- Discovery: ~15 seconds
- 20 profiles × 2 seconds delay: 40 seconds
- Page loads: 90 seconds

## Response Format

```json
{
  "items": [
    {
      "id": "tiktok-bel2blessed-1234567890",
      "title": "Bel 🐞",
      "description": "Bio text here...",
      "url": "https://www.tiktok.com/@bel2blessed",
      "thumbnail": "https://avatar-url...",
      "metadata": {
        "platform": "tiktok",
        "username": "bel2blessed",
        "displayName": "Bel 🐞",
        "stats": {
          "following": 288,
          "followers": 126400,
          "likes": 10700000,
          "videoCount": 75
        },
        "engagement": {
          "rate": 84.65
        },
        "playlists": [
          { "name": "God", "url": "...", "count": 9 },
          { "name": "him!", "url": "...", "count": 53 }
        ],
        "bioLink": "",
        "isVerified": false,
        "discoverSource": {
          "category": "Comedy",
          "videoViews": "1.2M",
          "discoveredAt": "2026-02-01T12:00:00.000Z"
        },
        "scrapedAt": "2026-02-01T12:01:00.000Z"
      }
    }
  ],
  "summary": {
    "category": "Comedy",
    "creatorsDiscovered": 10,
    "profilesScraped": 8,
    "profilesFailed": 2,
    "totalFollowers": 2500000,
    "avgEngagementRate": 75.5,
    "processingTime": 45000
  }
}
```

## Rate Limiting Guidelines

### Safe Limits (Recommended)
- **Max KOLs per task**: 5-10
- **Delay between profiles**: 3-5 seconds
- **Tasks per hour**: 6-10
- **Categories per session**: 1-2

### Moderate Limits
- **Max KOLs per task**: 10-15
- **Delay between profiles**: 2-3 seconds
- **Tasks per hour**: 4-6
- **Categories per session**: 2-3

### Aggressive Limits (Higher Risk)
- **Max KOLs per task**: 15-20
- **Delay between profiles**: 1-2 seconds
- **Tasks per hour**: 2-4
- **Categories per session**: 3+

## Error Handling

The integrated scraper handles failures gracefully:

1. **Profile Load Failure**: Logs error, continues to next profile
2. **Data Extraction Failure**: Logs error, continues to next profile
3. **Network Timeout**: Retries once, then skips

Results include:
- `profilesScraped`: Number of successful profiles
- `profilesFailed`: Number of failed profiles

## Best Practices

1. **Start Conservative**: Begin with small batches (5 KOLs, 3s delay)
2. **Monitor Success Rate**: If failures increase, add more delay
3. **Vary Categories**: Don't scrape the same category repeatedly
4. **Spread Out Tasks**: Run tasks throughout the day, not in bursts
5. **Check Results**: Verify data quality before scaling up

## Performance Benchmarks

| Configuration | Time | Success Rate | Risk Level |
|--------------|------|--------------|------------|
| 5 KOLs, 5s delay | ~45s | 95%+ | Low |
| 10 KOLs, 3s delay | ~1.5m | 90%+ | Low-Medium |
| 15 KOLs, 2s delay | ~2m | 85%+ | Medium |
| 20 KOLs, 1s delay | ~2.5m | 75%+ | High |

## Comparison: Separate vs Integrated

### Separate Scraping (Two API Calls)

```bash
# Step 1: Discover creators
POST /api/v1/scraping/tasks
{
  "platformId": "tiktok-explore",
  ...
}
# Returns: List of creator usernames

# Step 2: For each creator, scrape profile
POST /api/v1/scraping/tasks
{
  "platformId": "tiktok",
  "target": { "url": "https://www.tiktok.com/@username" }
}
```

**Pros**: More control, can filter creators before scraping
**Cons**: Multiple API calls, manual coordination needed

### Integrated Scraping (One API Call)

```bash
# One task does everything
POST /api/v1/scraping/tasks
{
  "platformId": "tiktok-explore-integrated",
  ...
}
```

**Pros**: Simple, automatic delays, built-in error handling
**Cons**: Less granular control, longer running tasks

## Troubleshooting

### High Failure Rate

**Symptoms**: `profilesFailed` > 30%

**Solutions**:
1. Increase `profileScrapeDelay` to 5000ms
2. Reduce `maxKOLs` to 5-10
3. Check network connectivity
4. Verify TikTok is accessible

### Slow Performance

**Symptoms**: `processingTime` > 5 minutes for 10 KOLs

**Solutions**:
1. Check if pages are loading slowly
2. Reduce `profileScrapeDelay` (if risk acceptable)
3. Reduce `maxScrolls` to 2

### No Creators Discovered

**Symptoms**: `creatorsDiscovered` = 0

**Solutions**:
1. Verify category name is correct
2. Check if explore page is loaded
3. Increase `maxScrolls` to 3-5
4. Try different category

## Files

- `src/content/tiktok/explore-integrated.ts` - Source code
- `dist/content/tiktok/explore-integrated.js` - Compiled scraper
- `src/background.ts` - Platform registration
- `build-bundle.js` - Build configuration

## Documentation Updates

- Added platform ID: `tiktok-explore-integrated`
- Platform timeout: 300000ms (5 minutes)
- URL pattern: `*://*.tiktok.com/explore*`
