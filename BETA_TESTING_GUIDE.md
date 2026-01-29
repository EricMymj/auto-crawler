# 🚀 Beta Testing Guide - Automation API Service

## 📋 Pre-Beta Checklist

### Essential Setup (Must Have)
- [ ] Node.js 18+ installed
- [ ] npm or yarn installed
- [ ] Supabase account (free tier works) OR use demo mode
- [ ] Browser for testing API endpoints
- [ ] Terminal/Command line access

### Optional But Recommended
- [ ] Postman or Insomnia for API testing
- [ ] Redis server (for production-like testing)
- [ ] Multiple browser profiles for automation testing

## 🎯 Beta Testing Scenarios

### Scenario 1: Quick Demo (No Database) - 5 minutes
Perfect for: Quick evaluation, no setup required

```bash
# 1. Start server in demo mode
DEMO_MODE=true npm run start:api

# 2. Test health endpoint
curl http://localhost:4000/health

# 3. Create a demo submission
curl -X POST http://localhost:4000/api/v1/submissions \
  -H "X-API-Key: sk_demo_123" \
  -H "Content-Type: application/json" \
  -d '{
    "platform": "hot100ai",
    "content": {
      "title": "My Awesome Product",
      "description": "This is a demo submission",
      "url": "https://example.com",
      "category": "Developer Tools"
    }
  }'

# 4. Check submission status
curl http://localhost:4000/api/v1/submissions \
  -H "X-API-Key: sk_demo_123"
```

### Scenario 2: Full Database Setup - 30 minutes
Perfect for: Production-like testing, real data persistence

```bash
# 1. Set up Supabase (one-time)
# - Create account at https://supabase.com
# - Create new project
# - Go to Settings > API
# - Copy URL and service_role key

# 2. Configure environment
cp .env.example .env
# Edit .env with your Supabase credentials

# 3. Run database migrations
./run-migrations.sh

# 4. Start the API server
npm run start:api

# 5. Run automated tests
node test-database-api.js
```

### Scenario 3: SDK Integration Test - 15 minutes
Perfect for: Testing SDK integration in your app

```javascript
// test-sdk-integration.js
const AutomationSDK = require('./automation-sdk.js');

async function testSDK() {
  // Initialize SDK
  const sdk = new AutomationSDK({
    apiUrl: 'http://localhost:4000',
    apiKey: 'sk_demo_test_123'
  });

  // Test health check
  const health = await sdk.checkHealth();
  console.log('Health:', health);

  // Create a submission
  const submission = await sdk.createSubmission({
    platform: 'producthunt',
    content: {
      title: 'Beta Test Product',
      description: 'Testing the SDK integration',
      url: 'https://myproduct.com'
    }
  });
  console.log('Created submission:', submission);

  // Track progress in real-time
  const unsubscribe = sdk.trackSubmission(submission.id, (update) => {
    console.log('Progress:', update);
  });

  // Wait and then cleanup
  setTimeout(() => {
    unsubscribe();
    sdk.disconnect();
  }, 10000);
}

testSDK();
```

### Scenario 4: Multi-Platform Campaign - 20 minutes
Perfect for: Testing campaign orchestration

```bash
# Create a campaign targeting multiple platforms
curl -X POST http://localhost:4000/api/v1/campaigns \
  -H "X-API-Key: sk_demo_123" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Product Launch Campaign",
    "platforms": ["hot100ai", "producthunt", "twitter"],
    "content": {
      "title": "Amazing New Product",
      "description": "Revolutionary tool for developers",
      "url": "https://example.com",
      "tags": ["dev-tools", "automation", "api"]
    }
  }'

# Start the campaign
curl -X POST http://localhost:4000/api/v1/campaigns/{campaign_id}/start \
  -H "X-API-Key: sk_demo_123"
```

### Scenario 5: Load Testing - 10 minutes
Perfect for: Testing rate limits and performance

```javascript
// load-test.js
const axios = require('axios');

async function loadTest() {
  const apiKey = 'sk_demo_test';
  const requests = [];

  console.log('Sending 50 requests...');

  // Send 50 requests rapidly
  for (let i = 0; i < 50; i++) {
    requests.push(
      axios.get('http://localhost:4000/api/v1/submissions', {
        headers: { 'X-API-Key': apiKey }
      }).catch(err => ({
        status: err.response?.status,
        message: err.response?.data?.error
      }))
    );
  }

  const results = await Promise.all(requests);

  // Analyze results
  const successful = results.filter(r => r.data).length;
  const rateLimited = results.filter(r => r.status === 429).length;

  console.log(`Successful: ${successful}`);
  console.log(`Rate Limited: ${rateLimited}`);
  console.log('Rate limiting is', rateLimited > 0 ? 'working ✅' : 'not working ❌');
}

loadTest();
```

## 📊 What to Test

### 1. API Key Management
- [ ] Create new API key
- [ ] List your API keys
- [ ] Use API key for authentication
- [ ] Revoke API key
- [ ] Verify revoked key is rejected

### 2. Submission Flow
- [ ] Create submission without profile (demo mode)
- [ ] Create submission with profile
- [ ] Check submission status
- [ ] Track real-time progress
- [ ] Retry failed submission
- [ ] List all submissions

### 3. Rate Limiting
- [ ] Send requests under limit (should work)
- [ ] Send requests over limit (should get 429)
- [ ] Check rate limit headers
- [ ] Wait for reset and retry

### 4. Error Handling
- [ ] Invalid API key (should get 401)
- [ ] Missing required fields (should get 400)
- [ ] Invalid platform (should get error)
- [ ] Server errors are handled gracefully

### 5. WebSocket Real-time Updates
- [ ] Connect to WebSocket
- [ ] Subscribe to submission updates
- [ ] Receive progress notifications
- [ ] Handle disconnection/reconnection

## 🐛 How to Report Issues

### What We Need
1. **Error Description**: What happened vs what you expected
2. **Steps to Reproduce**: Exact commands/code you ran
3. **Environment**: OS, Node version, database setup
4. **Logs**: Error messages, stack traces
5. **API Response**: Full response including headers

### Issue Template
```markdown
**Environment:**
- OS: [e.g., macOS 14.0]
- Node: [e.g., v18.17.0]
- Database: [Supabase/Demo mode]
- API Version: [from /health endpoint]

**Description:**
[What happened]

**Expected Behavior:**
[What should happen]

**Steps to Reproduce:**
1. Start server with: `[command]`
2. Send request: `[curl/code]`
3. Observe: [result]

**Error Output:**
```
[Paste error here]
```

**Additional Context:**
[Any other relevant information]
```

## 📈 Performance Baselines

Expected performance metrics for comparison:

| Metric | Expected | Your Result |
|--------|----------|-------------|
| API Response Time | 50-200ms | ___ ms |
| Rate Limit | 100 req/min | ___ req/min |
| WebSocket Latency | <100ms | ___ ms |
| Submission Processing | 5-30s | ___ s |
| Database Query | <50ms | ___ ms |

## 🎁 Beta Tester Rewards

As a beta tester, you'll receive:
1. **Early Access**: First to use new features
2. **Direct Support**: Priority bug fixes
3. **Attribution**: Listed as contributor
4. **Free Credits**: API credits for production use
5. **Influence**: Your feedback shapes the product

## 💡 Feedback Areas

We're particularly interested in feedback on:

### Functionality
- Missing features you need
- Confusing API design
- Performance bottlenecks
- Error messages clarity

### Developer Experience
- SDK ease of use
- Documentation quality
- Setup complexity
- Debugging difficulty

### Use Cases
- Your specific use case
- Platforms you need supported
- Integration requirements
- Scaling needs

## 🚦 Quick Troubleshooting

### Server Won't Start
```bash
# Check Node version
node --version  # Should be 18+

# Check dependencies
npm install

# Check port availability
lsof -i :4000  # Should show nothing

# Try demo mode
DEMO_MODE=true npm run start:api
```

### Database Connection Failed
```bash
# Check environment variables
cat .env | grep SUPABASE

# Test connection manually
curl YOUR_SUPABASE_URL/rest/v1/ \
  -H "apikey: YOUR_SUPABASE_KEY"

# Use demo mode instead
DEMO_MODE=true npm run start:api
```

### API Key Not Working
```bash
# Ensure key starts with sk_
# Check rate limits aren't exceeded
# Verify database has api_keys table
# Try demo mode with sk_demo_123
```

## 📞 Get Help

### Resources
- **Documentation**: `/docs` folder
- **Examples**: `/examples` folder
- **Test Scripts**: `test-*.js` files
- **Context**: `PROJECT_CONTEXT.md`

### Contact
- **GitHub Issues**: Best for bugs/features
- **Email**: [your-email]
- **Discord**: [invite-link]
- **Office Hours**: [schedule]

## ✅ After Testing

Please share:
1. **Test Results**: Which scenarios passed/failed
2. **Performance Metrics**: Your measured values
3. **Feature Requests**: Top 3 features you need
4. **Overall Feedback**: Rate experience 1-10
5. **Would You Use It**: Yes/No and why

## 🎉 Thank You!

Your testing helps make this API production-ready. Every bug found, feature suggested, and feedback shared directly improves the product for everyone.

**Ready to start?** Pick Scenario 1 for a quick demo or dive into Scenario 2 for the full experience!

---

## 📝 Testing Log Template

```
Date: ___________
Tester: ___________
Version: ___________

Scenario 1: ✅/❌ Notes: ___________
Scenario 2: ✅/❌ Notes: ___________
Scenario 3: ✅/❌ Notes: ___________
Scenario 4: ✅/❌ Notes: ___________
Scenario 5: ✅/❌ Notes: ___________

Overall Experience: ___/10
Would Use: Yes/No
Critical Issues: ___________
Nice-to-Haves: ___________
```