import { Client as PgClient } from 'pg';
import Redis from 'ioredis';
import * as dotenv from 'dotenv';
import * as path from 'path';

// Load .env.development by default
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') });

interface HealthStatus {
  component: string;
  target: string;
  status: 'HEALTHY' | 'UNHEALTHY';
  latencyMs: number;
  details: string;
}

const reports: HealthStatus[] = [];

async function checkFloci(): Promise<HealthStatus> {
  const endpoint = process.env.AWS_ENDPOINT_URL || 'http://localhost:4566';
  const start = Date.now();
  try {
    const res = await fetch(`${endpoint}/_floci/health`);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const data = (await res.json()) as any;
    return {
      component: 'Floci (AWS Cloud Emulator)',
      target: endpoint,
      status: 'HEALTHY',
      latencyMs: Date.now() - start,
      details: `Version ${data.version} (${data.edition}), ${Object.keys(data.services || {}).length} services running`,
    };
  } catch (err: any) {
    return {
      component: 'Floci (AWS Cloud Emulator)',
      target: endpoint,
      status: 'UNHEALTHY',
      latencyMs: Date.now() - start,
      details: err.message || String(err),
    };
  }
}

async function checkFlociUI(): Promise<HealthStatus> {
  const endpoint = process.env.FLOCI_UI_ENDPOINT || 'http://localhost:4501';
  const start = Date.now();
  try {
    const res = await fetch(`${endpoint}/api/clouds/aws/services`);
    if (!res.ok) throw new Error(`HTTP error ${res.status}`);
    const services = (await res.json()) as any[];
    return {
      component: 'Floci Web Console (UI)',
      target: endpoint,
      status: 'HEALTHY',
      latencyMs: Date.now() - start,
      details: `Web Console API responsive, ${services.length} UI service views registered`,
    };
  } catch (err: any) {
    return {
      component: 'Floci Web Console (UI)',
      target: endpoint,
      status: 'UNHEALTHY',
      latencyMs: Date.now() - start,
      details: err.message || String(err),
    };
  }
}

async function checkPostgreSQL(): Promise<HealthStatus> {
  const start = Date.now();
  const pgClient = new PgClient({
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 5432,
    database: process.env.DB_NAME || 'clouddoc',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgrespassword',
    connectionTimeoutMillis: 5000,
  });

  try {
    await pgClient.connect();
    const verRes = await pgClient.query('SELECT version();');
    await pgClient.query('CREATE TABLE IF NOT EXISTS _healthcheck_probe (id SERIAL PRIMARY KEY, probe_at TIMESTAMPTZ);');
    await pgClient.query('INSERT INTO _healthcheck_probe (probe_at) VALUES (NOW());');
    const countRes = await pgClient.query('SELECT COUNT(*) FROM _healthcheck_probe;');
    await pgClient.query('DROP TABLE IF EXISTS _healthcheck_probe;');
    await pgClient.end();

    const versionStr = verRes.rows[0]?.version?.split(' ')?.[1] || '16';
    return {
      component: 'PostgreSQL Relational DB',
      target: `${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}/${process.env.DB_NAME || 'clouddoc'}`,
      status: 'HEALTHY',
      latencyMs: Date.now() - start,
      details: `PostgreSQL ${versionStr} (Connected, DDL test write & read verified)`,
    };
  } catch (err: any) {
    try { await pgClient.end(); } catch {}
    return {
      component: 'PostgreSQL Relational DB',
      target: `${process.env.DB_HOST || 'localhost'}:${process.env.DB_PORT || 5432}`,
      status: 'UNHEALTHY',
      latencyMs: Date.now() - start,
      details: err.message || String(err),
    };
  }
}

async function checkRedis(): Promise<HealthStatus> {
  const start = Date.now();
  const host = process.env.REDIS_HOST || 'localhost';
  const port = Number(process.env.REDIS_PORT) || 6379;
  const redis = new Redis({
    host,
    port,
    connectTimeout: 5000,
    maxRetriesPerRequest: 1,
  });

  try {
    const ping = await redis.ping();
    if (ping !== 'PONG') throw new Error(`Unexpected ping response: ${ping}`);
    const key = `healthcheck:${Date.now()}`;
    await redis.set(key, 'verified', 'EX', 10);
    const val = await redis.get(key);
    await redis.del(key);
    redis.disconnect();

    return {
      component: 'Redis In-Memory Cache',
      target: `${host}:${port}`,
      status: 'HEALTHY',
      latencyMs: Date.now() - start,
      details: `PING PONG ok, SET/GET/DEL lifecycle verified (val: ${val})`,
    };
  } catch (err: any) {
    redis.disconnect();
    return {
      component: 'Redis In-Memory Cache',
      target: `${host}:${port}`,
      status: 'UNHEALTHY',
      latencyMs: Date.now() - start,
      details: err.message || String(err),
    };
  }
}

async function main() {
  console.log('='.repeat(80));
  console.log('  CLOUDDOC ENTERPRISE - INFRASTRUCTURE HEALTH VERIFICATION');
  console.log(`  Environment File: .env.development`);
  console.log(`  Timestamp:        ${new Date().toISOString()}`);
  console.log('='.repeat(80));
  console.log('');

  reports.push(await checkFloci());
  reports.push(await checkFlociUI());
  reports.push(await checkPostgreSQL());
  reports.push(await checkRedis());

  console.log(
    String('COMPONENT').padEnd(30) +
    String('TARGET').padEnd(25) +
    String('STATUS').padEnd(12) +
    String('LATENCY').padEnd(10) +
    'DETAILS'
  );
  console.log('-'.repeat(110));

  for (const r of reports) {
    const status = r.status === 'HEALTHY' ? '✅ HEALTHY' : '❌ DOWN';
    console.log(
      r.component.padEnd(30) +
      r.target.padEnd(25) +
      status.padEnd(12) +
      `${r.latencyMs}ms`.padEnd(10) +
      r.details
    );
  }
  console.log('-'.repeat(110));

  const allHealthy = reports.every(r => r.status === 'HEALTHY');
  if (allHealthy) {
    console.log('RESULT: ALL CORE INFRASTRUCTURE CONTAINERS ARE HEALTHY AND ACCESSIBLE!');
  } else {
    console.error('RESULT: ONE OR MORE SERVICES FAILED HEALTH CHECKS.');
    process.exit(1);
  }
  console.log('='.repeat(110));
}

main().catch(console.error);

