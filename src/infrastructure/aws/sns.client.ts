import { SNSClient } from '@aws-sdk/client-sns';
import { getAwsClientConfig } from '../../config/aws.config';

let snsInstance: SNSClient | null = null;

export function getSNSClient(): SNSClient {
  if (!snsInstance) {
    snsInstance = new SNSClient(getAwsClientConfig());
  }
  return snsInstance;
}

