import { LambdaClient } from '@aws-sdk/client-lambda';
import { getAwsClientConfig } from '../../config/aws.config';

let lambdaInstance: LambdaClient | null = null;

export function getLambdaClient(): LambdaClient {
  if (!lambdaInstance) {
    lambdaInstance = new LambdaClient(getAwsClientConfig());
  }
  return lambdaInstance;
}

