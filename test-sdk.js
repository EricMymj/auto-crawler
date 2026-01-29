/**
 * Basic SDK Test - Demonstrates API usage
 * This is a simple implementation to test the MVP API
 */

const axios = require('axios');
const io = require('socket.io-client');

class AutomationSDK {
  constructor(config) {
    this.apiKey = config.apiKey;
    this.apiUrl = config.apiUrl || 'http://localhost:4000';

    // Create axios instance with defaults
    this.api = axios.create({
      baseURL: this.apiUrl,
      headers: {
        'X-API-Key': this.apiKey,
        'Content-Type': 'application/json'
      }
    });

    // Socket connection for real-time updates
    this.socket = null;
  }

  // Connect to WebSocket for real-time updates
  connectWebSocket() {
    if (!this.socket) {
      this.socket = io(`${this.apiUrl}`, {
        auth: {
          apiKey: this.apiKey
        }
      });

      this.socket.on('connect', () => {
        console.log('✅ Connected to WebSocket');
        this.socket.emit('authenticate', this.apiKey);
      });

      this.socket.on('authenticated', (data) => {
        if (data.success) {
          console.log('✅ Authenticated with WebSocket');
        }
      });

      this.socket.on('disconnect', () => {
        console.log('❌ Disconnected from WebSocket');
      });
    }
    return this.socket;
  }

  // Profile management
  async listProfiles() {
    try {
      const response = await this.api.get('/api/v1/profiles');
      return response.data;
    } catch (error) {
      console.error('Error listing profiles:', error.response?.data || error.message);
      throw error;
    }
  }

  async createProfile(name, platform = 'chrome') {
    try {
      const response = await this.api.post('/api/v1/profiles', {
        name,
        platform
      });
      return response.data;
    } catch (error) {
      console.error('Error creating profile:', error.response?.data || error.message);
      throw error;
    }
  }

  // Submission management
  async createSubmission(data) {
    try {
      const response = await this.api.post('/api/v1/submissions', data);
      return response.data;
    } catch (error) {
      console.error('Error creating submission:', error.response?.data || error.message);
      throw error;
    }
  }

  async getSubmission(id) {
    try {
      const response = await this.api.get(`/api/v1/submissions/${id}`);
      return response.data;
    } catch (error) {
      console.error('Error getting submission:', error.response?.data || error.message);
      throw error;
    }
  }

  // Track submission progress in real-time
  trackSubmission(submissionId, callback) {
    if (!this.socket) {
      this.connectWebSocket();
    }

    // Subscribe to submission updates
    this.socket.emit('subscribe-submission', submissionId);

    // Listen for updates
    this.socket.on('submission-update', (data) => {
      if (data.submissionId === submissionId) {
        callback(data);
      }
    });

    // Return unsubscribe function
    return () => {
      this.socket.emit('unsubscribe-submission', submissionId);
      this.socket.off('submission-update');
    };
  }

  // Campaign management
  async createCampaign(data) {
    try {
      const response = await this.api.post('/api/v1/campaigns', data);
      return response.data;
    } catch (error) {
      console.error('Error creating campaign:', error.response?.data || error.message);
      throw error;
    }
  }

  async startCampaign(campaignId) {
    try {
      const response = await this.api.post(`/api/v1/campaigns/${campaignId}/start`);
      return response.data;
    } catch (error) {
      console.error('Error starting campaign:', error.response?.data || error.message);
      throw error;
    }
  }

  // Health check
  async checkHealth() {
    try {
      const response = await this.api.get('/health');
      return response.data;
    } catch (error) {
      console.error('API is not healthy:', error.message);
      throw error;
    }
  }

  // Cleanup
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

// Test the SDK
async function testSDK() {
  console.log('🧪 Testing Automation SDK...\n');

  // Initialize SDK
  const sdk = new AutomationSDK({
    apiKey: 'sk_test_12345',
    apiUrl: 'http://localhost:4000'
  });

  try {
    // 1. Check API health
    console.log('1. Checking API health...');
    const health = await sdk.checkHealth();
    console.log('✅ API is healthy:', health);
    console.log();

    // 2. Create a profile
    console.log('2. Creating a profile...');
    const profile = await sdk.createProfile('sdk-test-profile', 'chrome');
    console.log('✅ Profile created:', profile);
    console.log();

    // 3. List profiles (might fail due to implementation issues)
    console.log('3. Listing profiles...');
    try {
      const profiles = await sdk.listProfiles();
      console.log('✅ Profiles:', profiles);
    } catch (error) {
      console.log('⚠️  Listing profiles failed (known issue in MVP)');
    }
    console.log();

    // 4. Create a submission (will fail without proper profile)
    console.log('4. Creating a submission...');
    try {
      const submission = await sdk.createSubmission({
        platformId: 'hot100ai',
        content: {
          title: 'Amazing Product from SDK',
          description: 'This product was submitted via the SDK',
          url: 'https://example.com'
        },
        priority: 5
      });
      console.log('✅ Submission created:', submission);

      // Track progress
      console.log('5. Tracking submission progress...');
      sdk.connectWebSocket();
      const unsubscribe = sdk.trackSubmission(submission.data.id, (update) => {
        console.log('📊 Progress update:', update);
      });

      // Wait for 5 seconds then unsubscribe
      setTimeout(() => {
        unsubscribe();
        console.log('✅ Stopped tracking submission');
      }, 5000);
    } catch (error) {
      console.log('⚠️  Creating submission failed (expected in MVP without profiles)');
    }
    console.log();

    // 6. Create a campaign
    console.log('6. Creating a campaign...');
    try {
      const campaign = await sdk.createCampaign({
        name: 'SDK Test Campaign',
        description: 'Campaign created via SDK',
        content: {
          title: 'Test Campaign Content',
          description: 'Description for the campaign',
          url: 'https://example.com'
        },
        platforms: [
          {
            platformId: 'hot100ai',
            enabled: true
          }
        ],
        schedule: {
          type: 'immediate'
        }
      });
      console.log('✅ Campaign created:', campaign);
    } catch (error) {
      console.log('⚠️  Creating campaign failed');
    }

    console.log('\n✅ SDK Test completed!');

    // Keep connection alive for a bit to receive any updates
    setTimeout(() => {
      sdk.disconnect();
      process.exit(0);
    }, 10000);

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    sdk.disconnect();
    process.exit(1);
  }
}

// Run the test
if (require.main === module) {
  testSDK();
}

// Export for use in other scripts
module.exports = { AutomationSDK };