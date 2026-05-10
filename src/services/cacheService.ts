import { Redis } from '@upstash/redis';
import { config } from '../config.js';

export class CacheService {
  private client: Redis;
  private defaultTTL: number;

  constructor() {
    this.client = new Redis({
      url: process.env.REDIS_URL || config.redis.url,
      token: process.env.REDIS_TOKEN,
    });
    this.defaultTTL = config.cache.defaultTTL;
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const data = await this.client.get<T>(key);
      return data ?? null;
    } catch (error) {
      console.error('Cache get error:', error);
      return null;
    }
  }

  async set<T>(key: string, value: T, ttl?: number): Promise<boolean> {
    try {
      const expireTime = ttl || this.defaultTTL;
      await this.client.set(key, value, { ex: expireTime });
      return true;
    } catch (error) {
      console.error('Cache set error:', error);
      return false;
    }
  }

  async delete(key: string): Promise<boolean> {
    try {
      await this.client.del(key);
      return true;
    } catch (error) {
      console.error('Cache delete error:', error);
      return false;
    }
  }

  async exists(key: string): Promise<boolean> {
    try {
      const result = await this.client.exists(key);
      return result === 1;
    } catch (error) {
      console.error('Cache exists error:', error);
      return false;
    }
  }

  async invalidatePattern(pattern: string): Promise<number> {
    try {
      const keys = await this.client.keys(pattern);
      if (keys.length === 0) return 0;

      const deleted = await this.client.del(...keys);
      return deleted;
    } catch (error) {
      console.error('Cache invalidate error:', error);
      return 0;
    }
  }

  async ping(): Promise<boolean> {
    try {
      const result = await this.client.ping();
      return result === 'PONG';
    } catch {
      return false;
    }
  }

  generateFlightCacheKey(origin?: string, destination?: string, date?: string): string {
    const parts = ['flights'];
    if (origin) parts.push(origin);
    if (destination) parts.push(destination);
    if (date) parts.push(date);
    return parts.join(':');
  }

  generateAirlineCacheKey(): string {
    return 'airlines:all';
  }

  generateAirportCacheKey(): string {
    return 'airports:all';
  }
}

export const cacheService = new CacheService();