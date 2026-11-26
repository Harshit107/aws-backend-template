import { SSMClient } from '@aws-sdk/client-ssm';
import { getAwsClientConfig } from '../../config/aws.config';

let ssmInstance: SSMClient | null = null;

export function getSSMClient(): SSMClient {
  if (!ssmInstance) {
    ssmInstance = new SSMClient(getAwsClientConfig());
  }
  return ssmInstance;
}

