import { app } from './app';
import { env } from './config/env';
import { documentRepository } from './modules/documents/document.repository';
import { bootstrapAwsResources } from '../infra/scripts/init-resources';
import { db } from './infrastructure/database/db';
import { getRedisClient } from './infrastructure/cache/redis.client';

async function bootstrap() {
  console.log('='.repeat(70));
  console.log(`  STARTING CLOUDDOC BACKEND (Environment: ${env.NODE_ENV})`);
  console.log(`  Architecture:     Feature-Based Modular Monolith`);
  console.log(`  Port:             ${env.PORT}`);
  console.log(`  Floci Endpoint:   ${env.AWS_ENDPOINT_URL || 'AWS Production'}`);
  console.log(`  PostgreSQL Host:  ${env.DB_HOST}:${env.DB_PORT}/${env.DB_NAME}`);
  console.log(`  Redis Host:       ${env.REDIS_HOST}:${env.REDIS_PORT}`);
  console.log('='.repeat(70));

  try {
    // 1. Initialize PostgreSQL database tables
    console.log('[Bootstrap] Initializing PostgreSQL database tables...');
    await documentRepository.initTable();
    console.log('✅ PostgreSQL tables verified.');

    // 2. Automatically ensure AWS resources are provisioned in Floci
    if (env.AWS_ENDPOINT_URL) {
      console.log('[Bootstrap] Ensuring Floci AWS resources are initialized...');
      await bootstrapAwsResources();
    }

    // 3. Connect to Redis
    getRedisClient();

    // 4. Start HTTP Server
    const server = app.listen(env.PORT, () => {
      console.log('');
      console.log(`🚀 API Server running at:       http://localhost:${env.PORT}${env.API_PREFIX}`);
      console.log(`💓 Health check at:             http://localhost:${env.PORT}/health`);
      console.log(`🌐 Floci Web Console UI at:     http://localhost:4501`);
      console.log('');
    });

    const shutdown = async (signal: string) => {
      console.log(`\n[Shutdown] Received ${signal}. Draining connections...`);
      server.close(async () => {
        try {
          await db.end();
          getRedisClient().disconnect();
          console.log('[Shutdown] Connections closed cleanly. Exiting.');
          process.exit(0);
        } catch (err) {
          console.error('[Shutdown] Error closing connections:', err);
          process.exit(1);
        }
      });
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  } catch (err) {
    console.error('Fatal bootstrap failure:', err);
    process.exit(1);
  }
}

bootstrap();
