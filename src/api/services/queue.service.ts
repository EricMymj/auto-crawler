import Queue from 'bull';
import { SubmissionJob } from '../../services/submission-orchestrator';
import { orchestrator, io } from '../server';

// For MVP, we'll use an in-memory queue simulation
// In production, this would connect to Redis
class InMemoryQueue {
  private jobs: Map<string, any> = new Map();
  private processing: boolean = false;
  private jobCounter: number = 0;

  async add(name: string, data: any, options?: any) {
    const jobId = `job_${++this.jobCounter}`;
    const job = {
      id: jobId,
      name,
      data,
      options,
      status: 'waiting',
      createdAt: new Date()
    };

    this.jobs.set(jobId, job);

    // Process immediately for MVP
    setTimeout(() => this.processJob(jobId), 100);

    return job;
  }

  async processJob(jobId: string) {
    const job = this.jobs.get(jobId);
    if (!job) return;

    job.status = 'active';

    try {
      // Emit progress
      io.to(`submission:${job.data.submissionId}`).emit('submission-update', {
        submissionId: job.data.submissionId,
        status: 'processing',
        progress: 10,
        message: 'Starting submission...'
      });

      // Simulate processing
      await new Promise(resolve => setTimeout(resolve, 2000));

      io.to(`submission:${job.data.submissionId}`).emit('submission-update', {
        submissionId: job.data.submissionId,
        status: 'processing',
        progress: 50,
        message: 'Processing content...'
      });

      await new Promise(resolve => setTimeout(resolve, 2000));

      // Mark as completed
      job.status = 'completed';
      job.result = { success: true, submissionId: job.data.submissionId };

      io.to(`submission:${job.data.submissionId}`).emit('submission-update', {
        submissionId: job.data.submissionId,
        status: 'completed',
        progress: 100,
        message: 'Submission completed!'
      });

    } catch (error: any) {
      job.status = 'failed';
      job.error = error.message;

      io.to(`submission:${job.data.submissionId}`).emit('submission-update', {
        submissionId: job.data.submissionId,
        status: 'failed',
        error: error.message
      });
    }
  }

  on(event: string, handler: Function) {
    // Event handling for MVP
  }

  async close() {
    this.jobs.clear();
  }
}

// Export queue instance
export const submissionQueue = new InMemoryQueue();

// For future Redis implementation
export const createRedisQueue = () => {
  if (process.env.REDIS_HOST) {
    // Real Redis queue
    return new Queue('submissions', {
      redis: {
        host: process.env.REDIS_HOST || 'localhost',
        port: parseInt(process.env.REDIS_PORT || '6379'),
        password: process.env.REDIS_PASSWORD
      },
      defaultJobOptions: {
        removeOnComplete: 100,
        removeOnFail: 100,
        attempts: 3,
        backoff: {
          type: 'exponential',
          delay: 2000
        }
      }
    });
  }

  // Fallback to in-memory for MVP
  return new InMemoryQueue();
};