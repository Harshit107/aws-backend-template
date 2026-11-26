import { Request, Response } from 'express';
import { query } from '../../infrastructure/database/db';
import { getRedisClient } from '../../infrastructure/cache/redis.client';
import { env } from '../../config/env';

export async function healthHandler(req: Request, res: Response): Promise<void> {
  const health: Record<string, any> = {
    status: 'UP',
    timestamp: new Date().toISOString(),
    uptimeSeconds: Math.floor(process.uptime()),
    components: {},
  };

  try {
    const pgRes = await query('SELECT 1 as ok');
    health.components.postgres = pgRes[0]?.ok === 1 ? 'UP' : 'DOWN';
  } catch (err: any) {
    health.components.postgres = `DOWN (${err.message})`;
    health.status = 'DEGRADED';
  }

  try {
    const redis = getRedisClient();
    const pong = await redis.ping();
    health.components.redis = pong === 'PONG' ? 'UP' : 'DOWN';
  } catch (err: any) {
    health.components.redis = `DOWN (${err.message})`;
    health.status = 'DEGRADED';
  }

  try {
    const flociRes = await fetch(`${env.AWS_ENDPOINT_URL}/_floci/health`);
    health.components.floci = flociRes.ok ? 'UP' : 'DOWN';
  } catch (err: any) {
    health.components.floci = `DOWN (${err.message})`;
    health.status = 'DEGRADED';
  }

  const statusCode = health.status === 'UP' ? 200 : 503;
  res.status(statusCode).json(health);
}

