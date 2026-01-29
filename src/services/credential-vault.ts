/**
 * Secure credential storage with encryption
 */

import * as crypto from 'crypto';
import * as fs from 'fs/promises';
import * as path from 'path';
import { Profile, ProfileCredentials } from '../types/profile.types';

export class CredentialVault {
  private algorithm = 'aes-256-gcm';
  private keyLength = 32;
  private ivLength = 16;
  private saltLength = 64;
  private tagLength = 16;
  private iterations = 100000;
  private vaultPath: string;
  private masterKey: Buffer | null = null;

  constructor(vaultPath: string = path.join(process.cwd(), '.profiles-vault')) {
    this.vaultPath = vaultPath;
  }

  /**
   * Initialize vault with master password
   */
  async initialize(masterPassword: string): Promise<void> {
    // Derive key from master password
    const salt = await this.getSalt();
    this.masterKey = crypto.pbkdf2Sync(
      masterPassword,
      salt,
      this.iterations,
      this.keyLength,
      'sha256'
    );

    // Create vault directory if it doesn't exist
    await fs.mkdir(this.vaultPath, { recursive: true });
  }

  /**
   * Get or create salt for key derivation
   */
  private async getSalt(): Promise<Buffer> {
    const saltFile = path.join(this.vaultPath, '.salt');

    try {
      const salt = await fs.readFile(saltFile);
      return salt;
    } catch {
      // Create new salt if file doesn't exist
      const salt = crypto.randomBytes(this.saltLength);
      await fs.mkdir(this.vaultPath, { recursive: true });
      await fs.writeFile(saltFile, salt);
      return salt;
    }
  }

  /**
   * Encrypt credentials
   */
  private encrypt(data: string): { encrypted: string; iv: string; tag: string } {
    if (!this.masterKey) {
      throw new Error('Vault not initialized. Call initialize() first.');
    }

    const iv = crypto.randomBytes(this.ivLength);
    const cipher = crypto.createCipheriv(this.algorithm, this.masterKey, iv);

    let encrypted = cipher.update(data, 'utf8', 'hex');
    encrypted += cipher.final('hex');

    const tag = cipher.getAuthTag();

    return {
      encrypted,
      iv: iv.toString('hex'),
      tag: tag.toString('hex')
    };
  }

  /**
   * Decrypt credentials
   */
  private decrypt(encrypted: string, iv: string, tag: string): string {
    if (!this.masterKey) {
      throw new Error('Vault not initialized. Call initialize() first.');
    }

    const decipher = crypto.createDecipheriv(
      this.algorithm,
      this.masterKey,
      Buffer.from(iv, 'hex')
    );

    decipher.setAuthTag(Buffer.from(tag, 'hex'));

    let decrypted = decipher.update(encrypted, 'hex', 'utf8');
    decrypted += decipher.final('utf8');

    return decrypted;
  }

  /**
   * Save profile with encrypted credentials
   */
  async saveProfile(profile: Profile): Promise<void> {
    const profilePath = path.join(this.vaultPath, `${profile.metadata.id}.json`);

    // Encrypt sensitive credentials
    const credentialsJson = JSON.stringify(profile.credentials);
    const { encrypted, iv, tag } = this.encrypt(credentialsJson);

    // Save profile with encrypted credentials
    const secureProfile = {
      ...profile,
      credentials: {
        encrypted,
        iv,
        tag
      }
    };

    await fs.writeFile(profilePath, JSON.stringify(secureProfile, null, 2));
  }

  /**
   * Load profile with decrypted credentials
   */
  async loadProfile(profileId: string): Promise<Profile | null> {
    try {
      const profilePath = path.join(this.vaultPath, `${profileId}.json`);
      const data = await fs.readFile(profilePath, 'utf-8');
      const secureProfile = JSON.parse(data);

      // Decrypt credentials
      const decryptedCredentials = this.decrypt(
        secureProfile.credentials.encrypted,
        secureProfile.credentials.iv,
        secureProfile.credentials.tag
      );

      return {
        ...secureProfile,
        credentials: JSON.parse(decryptedCredentials)
      };
    } catch (error) {
      console.error(`Failed to load profile ${profileId}:`, error);
      return null;
    }
  }

  /**
   * List all profile IDs
   */
  async listProfiles(): Promise<string[]> {
    try {
      const files = await fs.readdir(this.vaultPath);
      return files
        .filter(f => f.endsWith('.json'))
        .map(f => f.replace('.json', ''));
    } catch {
      return [];
    }
  }

  /**
   * Delete a profile
   */
  async deleteProfile(profileId: string): Promise<void> {
    const profilePath = path.join(this.vaultPath, `${profileId}.json`);
    await fs.unlink(profilePath);
  }

  /**
   * Export encrypted backup
   */
  async exportBackup(backupPath: string): Promise<void> {
    const profiles = await this.listProfiles();
    const backup: any[] = [];

    for (const profileId of profiles) {
      const profilePath = path.join(this.vaultPath, `${profileId}.json`);
      const data = await fs.readFile(profilePath, 'utf-8');
      backup.push(JSON.parse(data));
    }

    // Additional encryption layer for backup
    const backupJson = JSON.stringify(backup);
    const { encrypted, iv, tag } = this.encrypt(backupJson);

    await fs.writeFile(backupPath, JSON.stringify({
      version: '1.0',
      timestamp: new Date().toISOString(),
      data: { encrypted, iv, tag }
    }, null, 2));
  }

  /**
   * Import encrypted backup
   */
  async importBackup(backupPath: string): Promise<void> {
    const backupData = JSON.parse(await fs.readFile(backupPath, 'utf-8'));

    const decryptedBackup = this.decrypt(
      backupData.data.encrypted,
      backupData.data.iv,
      backupData.data.tag
    );

    const profiles = JSON.parse(decryptedBackup);

    for (const profile of profiles) {
      const profilePath = path.join(this.vaultPath, `${profile.metadata.id}.json`);
      await fs.writeFile(profilePath, JSON.stringify(profile, null, 2));
    }
  }

  /**
   * Verify master password
   */
  async verifyPassword(password: string): Promise<boolean> {
    try {
      const salt = await this.getSalt();
      const testKey = crypto.pbkdf2Sync(
        password,
        salt,
        this.iterations,
        this.keyLength,
        'sha256'
      );

      // Try to decrypt a test profile to verify password
      const profiles = await this.listProfiles();
      if (profiles.length > 0) {
        const profilePath = path.join(this.vaultPath, `${profiles[0]}.json`);
        const data = await fs.readFile(profilePath, 'utf-8');
        const secureProfile = JSON.parse(data);

        const decipher = crypto.createDecipheriv(
          this.algorithm,
          testKey,
          Buffer.from(secureProfile.credentials.iv, 'hex')
        );
        decipher.setAuthTag(Buffer.from(secureProfile.credentials.tag, 'hex'));

        decipher.update(secureProfile.credentials.encrypted, 'hex', 'utf8');
        decipher.final('utf8');

        return true;
      }

      return true; // No profiles to verify against
    } catch {
      return false;
    }
  }

  /**
   * Change master password
   */
  async changeMasterPassword(oldPassword: string, newPassword: string): Promise<void> {
    // Verify old password
    if (!await this.verifyPassword(oldPassword)) {
      throw new Error('Invalid current password');
    }

    // Load all profiles with old password
    await this.initialize(oldPassword);
    const profileIds = await this.listProfiles();
    const profiles: Profile[] = [];

    for (const id of profileIds) {
      const profile = await this.loadProfile(id);
      if (profile) profiles.push(profile);
    }

    // Re-encrypt with new password
    await this.initialize(newPassword);

    for (const profile of profiles) {
      await this.saveProfile(profile);
    }
  }
}