/**
 * JavaScript SDK for Automation API
 * Ready-to-use SDK for MVP testing
 */

const axios = require('axios');
const io = require('socket.io-client');

class AutomationSDK {
  constructor(config) {
    this.config = {
      apiUrl: 'http://localhost:4000',
      timeout: 30000,
      ...config
    };

    this.api = axios.create({
      baseURL: this.config.apiUrl,
      timeout: this.config.timeout,
      headers: {
        'X-API-Key': this.config.apiKey,
        'Content-Type': 'application/json'
      }
    });

    this.socket = null;
  }

  // Profile Management
  async listProfiles() {
    const response = await this.api.get('/api/v1/profiles');
    return response.data.data;
  }

  async createProfile(name, platform = 'chrome') {
    const response = await this.api.post('/api/v1/profiles', { name, platform });
    return response.data.data;
  }

  async getProfile(id) {
    const response = await this.api.get(`/api/v1/profiles/${id}`);
    return response.data.data;
  }

  async deleteProfile(id) {
    await this.api.delete(`/api/v1/profiles/${id}`);
  }

  // Submission Management
  async createSubmission(data) {
    const response = await this.api.post('/api/v1/submissions', data);
    return response.data.data;
  }

  async getSubmission(id) {
    const response = await this.api.get(`/api/v1/submissions/${id}`);
    return response.data.data;
  }

  async listSubmissions() {
    const response = await this.api.get('/api/v1/submissions');
    return response.data.data;
  }

  // Campaign Management
  async createCampaign(data) {
    const response = await this.api.post('/api/v1/campaigns', data);
    return response.data.data;
  }

  async getCampaign(id) {
    const response = await this.api.get(`/api/v1/campaigns/${id}`);
    return response.data.data;
  }

  async listCampaigns() {
    const response = await this.api.get('/api/v1/campaigns');
    return response.data.data;
  }

  async startCampaign(id) {
    const response = await this.api.post(`/api/v1/campaigns/${id}/start`);
    return response.data.data;
  }

  // Real-time tracking
  connectWebSocket() {
    if (!this.socket) {
      this.socket = io(this.config.apiUrl, {
        auth: {
          apiKey: this.config.apiKey
        }
      });

      this.socket.on('connect', () => {
        console.log('Connected to WebSocket');
        this.socket.emit('authenticate', this.config.apiKey);
      });

      this.socket.on('authenticated', (data) => {
        if (data.success) {
          console.log('Authenticated with WebSocket');
        }
      });

      this.socket.on('disconnect', () => {
        console.log('Disconnected from WebSocket');
      });
    }
    return this.socket;
  }

  trackSubmission(submissionId, callback) {
    const socket = this.connectWebSocket();

    socket.emit('subscribe-submission', submissionId);

    const handler = (data) => {
      if (data.submissionId === submissionId) {
        callback(data);
      }
    };

    socket.on('submission-update', handler);

    return () => {
      socket.emit('unsubscribe-submission', submissionId);
      socket.off('submission-update', handler);
    };
  }

  // Health check
  async checkHealth() {
    const response = await this.api.get('/health');
    return response.data;
  }

  // Cleanup
  disconnect() {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

// Export for both CommonJS and ES modules
if (typeof module !== 'undefined' && module.exports) {
  module.exports = AutomationSDK;
} else {
  window.AutomationSDK = AutomationSDK;
}