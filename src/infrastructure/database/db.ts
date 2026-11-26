import { Pool, PoolConfig } from 'pg';
import { env } from '../../config/env';

const poolConfig: PoolConfig = {
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  max: 20, // Connection pool limit
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
};

export const db = new Pool(poolConfig);

db.on('error', (err) => {
  console.error('[PostgreSQL Pool Error]:', err);
});

export async function query<T = any>(text: string, params?: any[]): Promise<T[]> {
  const start = Date.now();
  const res = await db.query(text, params);
  const duration = Date.now() - start;
  if (process.env.LOG_LEVEL === 'debug') {
    console.log(`[SQL Query] (${duration}ms):`, text, params);
  }
  return res.rows as T[];
}

