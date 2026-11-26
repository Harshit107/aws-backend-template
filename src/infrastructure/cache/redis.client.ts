import Redis from 'ioredis';
import { env } from '../../config/env';

let redisInstance: Redis | null = null;

export function getRedisClient(): Redis {
  if (!redisInstance) {
    redisInstance = new Redis({
      host: env.REDIS_HOST,
      port: env.REDIS_PORT,
      password: env.REDIS_PASSWORD || undefined,
      lazyConnect: false,
      maxRetriesPerRequest: 3,
    });

    redisInstance.on('connect', () => {
      console.log(`[Redis] Connected to ${env.REDIS_HOST}:${env.REDIS_PORT}`);
    });

    redisInstance.on('error', (err) => {
      console.error('[Redis Client Error]:', err);
    });
  }
  return redisInstance;
}

