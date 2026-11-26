import { z } from 'zod';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';

// Determine which .env file to load
const nodeEnv = process.env.NODE_ENV || 'development';
const envFile = `.env.${nodeEnv}`;
const envPath = path.resolve(process.cwd(), envFile);

if (fs.existsSync(envPath)) {
  dotenv.config({ path: envPath });
} else {
  dotenv.config(); // fallback to default .env if present
}

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().default(3000),
  API_PREFIX: z.string().default('/api/v1'),
  LOG_LEVEL: z.enum(['debug', 'info', 'warn', 'error']).default('info'),

  // PostgreSQL
  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().default(5433),
  DB_NAME: z.string().default('clouddoc'),
  DB_USER: z.string().default('postgres'),
  DB_PASSWORD: z.string().default('postgrespassword'),
  DATABASE_URL: z.string().optional(),

  // Redis
  REDIS_HOST: z.string().default('localhost'),
  REDIS_PORT: z.coerce.number().default(6379),
  REDIS_PASSWORD: z.string().optional(),
  REDIS_URL: z.string().optional(),

  // AWS Configuration
  AWS_REGION: z.string().default('us-east-1'),
  AWS_ACCESS_KEY_ID: z.string().optional(),
  AWS_SECRET_ACCESS_KEY: z.string().optional(),
  AWS_ENDPOINT_URL: z.string().optional(),
  AWS_S3_FORCE_PATH_STYLE: z
    .string()
    .transform((val) => val === 'true')
    .default(false),
  AWS_S3_PUBLIC_ENDPOINT: z.string().optional(),

  // AWS Resource Names
  S3_BUCKET_DOCUMENTS: z.string().default('clouddoc-documents'),
  SQS_EMAIL_QUEUE_NAME: z.string().default('clouddoc-email-queue'),
  SQS_EMAIL_DLQ_NAME: z.string().default('clouddoc-email-dlq'),
  SQS_DOC_QUEUE_NAME: z.string().default('clouddoc-doc-queue'),
  SNS_EVENTS_TOPIC_NAME: z.string().default('clouddoc-events-topic'),
  DYNAMODB_AUDIT_TABLE: z.string().default('clouddoc-audit-logs'),
  CLOUDWATCH_LOG_GROUP: z.string().default('/clouddoc/application'),
  SECRETS_MANAGER_SECRET_ID: z.string().default('clouddoc/app-secrets'),
  SSM_PARAM_PREFIX: z.string().default('/clouddoc/config'),
});

const parsed = envSchema.safeParse(process.env);

if (!parsed.success) {
  console.error('Invalid environment variables:');
  console.error(JSON.stringify(parsed.error.format(), null, 2));
  process.exit(1);
}

export const env = parsed.data;

export const isLocal = !!env.AWS_ENDPOINT_URL;
export const isProduction = env.NODE_ENV === 'production';
export const isTest = env.NODE_ENV === 'test';

