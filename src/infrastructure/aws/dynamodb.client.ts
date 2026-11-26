import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { getAwsClientConfig } from '../../config/aws.config';

let dynamoDbInstance: DynamoDBClient | null = null;

export function getDynamoDBClient(): DynamoDBClient {
  if (!dynamoDbInstance) {
    dynamoDbInstance = new DynamoDBClient(getAwsClientConfig());
  }
  return dynamoDbInstance;
}

