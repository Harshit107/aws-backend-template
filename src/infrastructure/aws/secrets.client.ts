import { SecretsManagerClient } from '@aws-sdk/client-secrets-manager';
import { getAwsClientConfig } from '../../config/aws.config';

let secretsManagerInstance: SecretsManagerClient | null = null;

export function getSecretsManagerClient(): SecretsManagerClient {
  if (!secretsManagerInstance) {
    secretsManagerInstance = new SecretsManagerClient(getAwsClientConfig());
  }
  return secretsManagerInstance;
}

