import { CloudWatchLogsClient } from '@aws-sdk/client-cloudwatch-logs';
import { getAwsClientConfig } from '../../config/aws.config';

let cloudWatchLogsInstance: CloudWatchLogsClient | null = null;

export function getCloudWatchLogsClient(): CloudWatchLogsClient {
  if (!cloudWatchLogsInstance) {
    cloudWatchLogsInstance = new CloudWatchLogsClient(getAwsClientConfig());
  }
  return cloudWatchLogsInstance;
}

