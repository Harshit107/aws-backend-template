import { SQSClient } from '@aws-sdk/client-sqs';
import { getAwsClientConfig } from '../../config/aws.config';

let sqsInstance: SQSClient | null = null;

export function getSQSClient(): SQSClient {
  if (!sqsInstance) {
    sqsInstance = new SQSClient(getAwsClientConfig());
  }
  return sqsInstance;
}

