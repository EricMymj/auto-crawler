# Hot100.ai Automatic Submission Research

## Overview
Hot100.ai is a platform described as "The Billboard for AI Builder Projects" that showcases AI projects with a voting/vibes system. Based on my analysis, here's what I've discovered about their submission process and potential automation methods.

## Key Findings

### 1. Authentication Requirements
- **Google OAuth Required**: The site uses Google OAuth for authentication
- **Supabase Backend**: The platform uses Supabase for data storage (domain: `wscvwmwxpdzszdcxnaja.supabase.co`)
- **Auth Token Storage**: Authentication tokens are stored in localStorage with the key pattern `sb-wscvwmwxpdzszdcxnaja-auth-token`

### 2. API Endpoints Discovered

From network analysis, the following API endpoints were identified:

- `/api/submissions?filter=hot100` - GET request to retrieve submissions
- `/api/chart/stats` - GET request for chart statistics
- `/api/stats/total-vibes` - GET request for total vibes count

### 3. Storage and Assets
- Project thumbnails are stored in Supabase storage:
  - Pattern: `https://wscvwmwxpdzszdcxnaja.supabase.co/storage/v1/object/public/project-assets/thumbnails/[project-id]-[timestamp].{png|jpg}`

### 4. Submission Process Analysis

Based on the site structure:

1. **Manual Submission Flow**:
   - Navigate to `/submit` page
   - Must be authenticated via Google OAuth
   - Fill out project submission form (exact fields not accessible without auth)
   - Upload project thumbnail
   - Submit project details

2. **Key Challenges for Automation**:
   - Google OAuth requirement makes direct API automation complex
   - No publicly documented API for submissions
   - Client-side validation and CSRF protection likely in place

## Automation Strategies

### Option 1: Browser Automation (Recommended)
Using tools like Puppeteer, Playwright, or Selenium:

```javascript
// Example using Playwright
const { chromium } = require('playwright');

async function submitToHot100AI(projectData) {
  const browser = await chromium.launch({ headless: false });
  const context = await browser.newContext();
  const page = await context.newPage();

  // Navigate to hot100.ai
  await page.goto('https://www.hot100.ai');

  // Click Sign In
  await page.click('button:has-text("SIGN IN")');

  // Handle Google OAuth (requires existing Google account)
  // This is the complex part - you'd need to:
  // 1. Enter email
  // 2. Enter password
  // 3. Handle 2FA if enabled
  // 4. Accept permissions

  // After authentication, navigate to submit page
  await page.goto('https://www.hot100.ai/submit');

  // Fill out submission form
  // (Fields would need to be identified after authentication)

  await browser.close();
}
```

### Option 2: Reverse Engineering the API
After obtaining a valid authentication token:

```javascript
// Theoretical approach (requires auth token)
async function submitViaAPI(authToken, projectData) {
  const response = await fetch('https://www.hot100.ai/api/submissions', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${authToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      title: projectData.title,
      description: projectData.description,
      url: projectData.url,
      thumbnail: projectData.thumbnailUrl,
      // Other required fields
    })
  });

  return response.json();
}
```

### Option 3: Semi-Automated Approach
Create a browser extension that:
1. Detects when user is on hot100.ai and authenticated
2. Provides a form to quickly fill submission details
3. Auto-fills the submission form
4. User manually reviews and submits

## Implementation Recommendations

1. **Browser Automation** is the most reliable approach but requires:
   - Handling Google OAuth (complex due to security measures)
   - Maintaining browser sessions
   - Dealing with CAPTCHAs if present

2. **Respect Rate Limits**: Implement delays between submissions to avoid being blocked

3. **Monitor for Changes**: The site is in BETA 2.0, so the submission process may change

4. **Consider Manual Review**: Even with automation, manual review of submissions is recommended to ensure quality

## Technical Considerations

### Authentication Persistence
- Auth tokens are stored in localStorage
- Session management through Supabase
- Google OAuth refresh tokens may be needed for long-term automation

### Required Project Data (Estimated)
Based on displayed projects, submissions likely require:
- Project title
- Description
- Project URL
- Thumbnail image (PNG/JPG)
- Category/tags
- Builder information

### Potential Obstacles
1. **CAPTCHA**: May be implemented to prevent automation
2. **Rate Limiting**: Likely has submission limits per user/IP
3. **Manual Review**: Projects may require manual approval before appearing
4. **Terms of Service**: Automated submissions may violate ToS

## Conclusion

While automatic submission to hot100.ai is technically possible through browser automation, it faces several challenges:
1. Google OAuth authentication complexity
2. Lack of public API documentation
3. Potential ToS violations
4. Anti-automation measures

The most practical approach would be to:
1. Contact hot100.ai directly to inquire about an official API
2. Use semi-automated browser tools to speed up manual submission
3. Build a tool that prepares submission data for quick manual entry

## Next Steps
1. Review hot100.ai's Terms of Service regarding automated submissions
2. Consider reaching out to the platform creators (contact available at /contact)
3. Monitor the platform for API documentation as it evolves from BETA