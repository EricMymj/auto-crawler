/**
 * Simplified SDK for MVP
 * Focuses on core functionality without complex dependencies
 */

import axios, { AxiosInstance, AxiosRequestConfig } from 'axios';
import { io, Socket } from 'socket.io-client';

export interface ClientConfig {
  apiKey: string;
  apiUrl?: string;
  timeout?: number;
}

export interface Profile {
  id: string;
  name: string;
  platform: string;
  status: string;
  createdAt?: Date;
}

export interface Submission {
  id: string;
  platformId: string;
  profileId?: string;
  content: any;
  status: string;
  progress?: number;
  createdAt: Date;
}

export interface Campaign {
  id: string;
  name: string;
  content: any;
  platforms: any[];
  status: string;
  createdAt: Date;
}

export class AutomationSDK {
  private api: AxiosInstance;
  private socket: Socket | null = null;
  private config: ClientConfig;

  constructor(config: ClientConfig) {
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
  }

  // Profile Management
  async listProfiles(): Promise<Profile[]> {
    const response = await this.api.get('/api/v1/profiles');
    return response.data.data;
  }

  async createProfile(name: string, platform = 'chrome'): Promise<Profile> {
    const response = await this.api.post('/api/v1/profiles', { name, platform });
    return response.data.data;
  }

  async getProfile(id: string): Promise<Profile> {
    const response = await this.api.get(`/api/v1/profiles/${id}`);
    return response.data.data;
  }

  async deleteProfile(id: string): Promise<void> {
    await this.api.delete(`/api/v1/profiles/${id}`);
  }

  // Submission Management
  async createSubmission(data: {
    platformId: string;
    profileId?: string;
    content: any;
    priority?: number;
  }): Promise<Submission> {
    const response = await this.api.post('/api/v1/submissions', data);
    return response.data.data;
  }

  async getSubmission(id: string): Promise<Submission> {
    const response = await this.api.get(`/api/v1/submissions/${id}`);
    return response.data.data;
  }

  async listSubmissions(): Promise<Submission[]> {
    const response = await this.api.get('/api/v1/submissions');
    return response.data.data;
  }

  // Campaign Management
  async createCampaign(data: {
    name: string;
    content: any;
    platforms: any[];
    schedule?: any;
  }): Promise<Campaign> {
    const response = await this.api.post('/api/v1/campaigns', data);
    return response.data.data;
  }

  async getCampaign(id: string): Promise<Campaign> {
    const response = await this.api.get(`/api/v1/campaigns/${id}`);
    return response.data.data;
  }

  async listCampaigns(): Promise<Campaign[]> {
    const response = await this.api.get('/api/v1/campaigns');
    return response.data.data;
  }

  async startCampaign(id: string): Promise<any> {
    const response = await this.api.post(`/api/v1/campaigns/${id}/start`);
    return response.data.data;
  }

  // Real-time tracking
  connectWebSocket(): Socket {
    if (!this.socket) {
      this.socket = io(this.config.apiUrl!, {
        auth: {
          apiKey: this.config.apiKey
        }
      });

      this.socket.on('connect', () => {
        console.log('Connected to WebSocket');
        this.socket?.emit('authenticate', this.config.apiKey);
      });

      this.socket.on('disconnect', () => {
        console.log('Disconnected from WebSocket');
      });
    }
    return this.socket;
  }

  trackSubmission(submissionId: string, callback: (update: any) => void): () => void {
    const socket = this.connectWebSocket();

    socket.emit('subscribe-submission', submissionId);
    socket.on('submission-update', (data) => {
      if (data.submissionId === submissionId) {
        callback(data);
      }
    });

    return () => {
      socket.emit('unsubscribe-submission', submissionId);
      socket.off('submission-update');
    };
  }

  // Health check
  async checkHealth(): Promise<any> {
    const response = await this.api.get('/health');
    return response.data;
  }

  // Cleanup
  disconnect(): void {
    if (this.socket) {
      this.socket.disconnect();
      this.socket = null;
    }
  }
}

// Export for CommonJS and ES modules
export default AutomationSDK;