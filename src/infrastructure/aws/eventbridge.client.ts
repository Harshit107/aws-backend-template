import { EventBridgeClient } from '@aws-sdk/client-eventbridge';
import { getAwsClientConfig } from '../../config/aws.config';

let eventBridgeInstance: EventBridgeClient | null = null;

export function getEventBridgeClient(): EventBridgeClient {
  if (!eventBridgeInstance) {
    eventBridgeInstance = new EventBridgeClient(getAwsClientConfig());
  }
  return eventBridgeInstance;
}

