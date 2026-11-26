import { env } from './env';

export interface AwsClientConfigOptions {
  serviceName?: string;
  forcePathStyle?: boolean;
}

/**
 * Builds standard AWS SDK v3 client configuration.
 * Automatically adapts between Floci (local emulation) and AWS (production cloud).
 */
export function getAwsClientConfig(options: AwsClientConfigOptions = {}) {
  const config: Record<string, any> = {
    region: env.AWS_REGION,
    maxAttempts: 3, // Built-in exponential backoff retry strategy
  };

  // If a local endpoint is specified (Floci / LocalStack)
  if (env.AWS_ENDPOINT_URL) {
    config.endpoint = env.AWS_ENDPOINT_URL;
  }

  // If explicit credentials are provided (Local development)
  if (env.AWS_ACCESS_KEY_ID && env.AWS_SECRET_ACCESS_KEY) {
    config.credentials = {
      accessKeyId: env.AWS_ACCESS_KEY_ID,
      secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
    };
  }
  // In production without static credentials, AWS SDK v3 automatically discovers credentials from:
  // 1. AWS_CONTAINER_CREDENTIALS_RELATIVE_URI (ECS Task Execution Role)
  // 2. AWS_WEB_IDENTITY_TOKEN_FILE (EKS Pod Identity / IRSA)
  // 3. EC2 Instance Metadata Service (IMDSv2)

  // S3 path style requirement for local emulators
  if (options.forcePathStyle !== undefined) {
    config.forcePathStyle = options.forcePathStyle;
  } else if (env.AWS_S3_FORCE_PATH_STYLE) {
    config.forcePathStyle = true;
  }

  return config;
}

