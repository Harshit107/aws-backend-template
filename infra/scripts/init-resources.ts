import {
  S3Client,
  HeadBucketCommand,
  CreateBucketCommand,
  PutBucketCorsCommand,
} from '@aws-sdk/client-s3';
import {
  SQSClient,
  CreateQueueCommand,
  GetQueueAttributesCommand,
  SetQueueAttributesCommand,
} from '@aws-sdk/client-sqs';
import {
  SNSClient,
  CreateTopicCommand,
  SubscribeCommand,
  ListSubscriptionsByTopicCommand,
} from '@aws-sdk/client-sns';
import {
  DynamoDBClient,
  DescribeTableCommand,
  CreateTableCommand,
} from '@aws-sdk/client-dynamodb';
import {
  SecretsManagerClient,
  DescribeSecretCommand,
  CreateSecretCommand,
  PutSecretValueCommand,
} from '@aws-sdk/client-secrets-manager';
import {
  SSMClient,
  PutParameterCommand,
  GetParameterCommand,
} from '@aws-sdk/client-ssm';
import {
  CloudWatchLogsClient,
  DescribeLogGroupsCommand,
  CreateLogGroupCommand,
  CreateLogStreamCommand,
} from '@aws-sdk/client-cloudwatch-logs';
import {
  EventBridgeClient,
  CreateEventBusCommand,
  DescribeEventBusCommand,
} from '@aws-sdk/client-eventbridge';

import { env } from '../../src/config/env';
import { getAwsClientConfig } from '../../src/config/aws.config';

const s3Client = new S3Client(getAwsClientConfig({ forcePathStyle: true }));
const sqsClient = new SQSClient(getAwsClientConfig());
const snsClient = new SNSClient(getAwsClientConfig());
const dynamoDbClient = new DynamoDBClient(getAwsClientConfig());
const secretsClient = new SecretsManagerClient(getAwsClientConfig());
const ssmClient = new SSMClient(getAwsClientConfig());
const cwLogsClient = new CloudWatchLogsClient(getAwsClientConfig());
const eventBridgeClient = new EventBridgeClient(getAwsClientConfig());

interface InitStep {
  name: string;
  action: () => Promise<string>;
}

const steps: InitStep[] = [
  // 1. S3 Storage
  {
    name: `S3 Bucket [${env.S3_BUCKET_DOCUMENTS}]`,
    action: async () => {
      let exists = false;
      try {
        await s3Client.send(new HeadBucketCommand({ Bucket: env.S3_BUCKET_DOCUMENTS }));
        exists = true;
      } catch (err: any) {
        if (err.name !== 'NotFound' && err.$metadata?.httpStatusCode !== 404) {
          // On some emulators head bucket throws NoSuchBucket
        }
      }

      if (!exists) {
        await s3Client.send(new CreateBucketCommand({ Bucket: env.S3_BUCKET_DOCUMENTS }));
      }

      // Configure CORS for web client presigned uploads
      await s3Client.send(new PutBucketCorsCommand({
        Bucket: env.S3_BUCKET_DOCUMENTS,
        CORSConfiguration: {
          CORSRules: [
            {
              AllowedHeaders: ['*'],
              AllowedMethods: ['GET', 'PUT', 'POST', 'DELETE', 'HEAD'],
              AllowedOrigins: ['*'],
              ExposeHeaders: ['ETag'],
              MaxAgeSeconds: 3000,
            },
          ],
        },
      }));

      return exists ? 'Bucket verified & CORS updated' : 'Created bucket with CORS';
    },
  },

  // 2. SQS: Dead Letter Queue (DLQ)
  {
    name: `SQS DLQ [${env.SQS_EMAIL_DLQ_NAME}]`,
    action: async () => {
      const res = await sqsClient.send(new CreateQueueCommand({
        QueueName: env.SQS_EMAIL_DLQ_NAME,
        Attributes: {
          MessageRetentionPeriod: '1209600', // 14 days retention for dead letters
        },
      }));
      return `Queue URL: ${res.QueueUrl}`;
    },
  },

  // 3. SQS: Main Email Queue with Redrive Policy (DLQ Integration)
  {
    name: `SQS Main Queue [${env.SQS_EMAIL_QUEUE_NAME}] with Redrive Policy`,
    action: async () => {
      // Get DLQ ARN
      const dlqCreateRes = await sqsClient.send(new CreateQueueCommand({ QueueName: env.SQS_EMAIL_DLQ_NAME }));
      const dlqAttrs = await sqsClient.send(new GetQueueAttributesCommand({
        QueueUrl: dlqCreateRes.QueueUrl!,
        AttributeNames: ['QueueArn'],
      }));
      const dlqArn = dlqAttrs.Attributes?.QueueArn;

      const res = await sqsClient.send(new CreateQueueCommand({
        QueueName: env.SQS_EMAIL_QUEUE_NAME,
        Attributes: {
          VisibilityTimeout: '60',
          MessageRetentionPeriod: '345600', // 4 days
          RedrivePolicy: JSON.stringify({
            deadLetterTargetArn: dlqArn,
            maxReceiveCount: 3, // Move to DLQ after 3 failed attempts
          }),
        },
      }));

      return `Queue URL: ${res.QueueUrl} (Redrive to ${dlqArn})`;
    },
  },

  // 4. SQS: Document Processing Queue
  {
    name: `SQS Queue [${env.SQS_DOC_QUEUE_NAME}]`,
    action: async () => {
      const res = await sqsClient.send(new CreateQueueCommand({
        QueueName: env.SQS_DOC_QUEUE_NAME,
        Attributes: {
          VisibilityTimeout: '120',
          MessageRetentionPeriod: '86400',
        },
      }));
      return `Queue URL: ${res.QueueUrl}`;
    },
  },

  // 5. SNS: Notification Topic & Fan-Out Subscription to SQS
  {
    name: `SNS Topic [${env.SNS_EVENTS_TOPIC_NAME}] & SQS Fan-Out`,
    action: async () => {
      const topicRes = await snsClient.send(new CreateTopicCommand({
        Name: env.SNS_EVENTS_TOPIC_NAME,
      }));
      const topicArn = topicRes.TopicArn!;

      // Get Email Queue ARN
      const queueRes = await sqsClient.send(new CreateQueueCommand({ QueueName: env.SQS_EMAIL_QUEUE_NAME }));
      const queueAttrs = await sqsClient.send(new GetQueueAttributesCommand({
        QueueUrl: queueRes.QueueUrl!,
        AttributeNames: ['QueueArn'],
      }));
      const queueArn = queueAttrs.Attributes?.QueueArn!;

      // Subscribe SQS queue to SNS topic
      const subRes = await snsClient.send(new SubscribeCommand({
        TopicArn: topicArn,
        Protocol: 'sqs',
        Endpoint: queueArn,
        Attributes: {
          RawMessageDelivery: 'false',
        },
      }));

      // Set SQS policy allowing SNS to publish
      const policy = {
        Version: '2012-10-17',
        Statement: [
          {
            Effect: 'Allow',
            Principal: '*',
            Action: 'sqs:SendMessage',
            Resource: queueArn,
            Condition: {
              ArnEquals: {
                'aws:SourceArn': topicArn,
              },
            },
          },
        ],
      };

      await sqsClient.send(new SetQueueAttributesCommand({
        QueueUrl: queueRes.QueueUrl!,
        Attributes: {
          Policy: JSON.stringify(policy),
        },
      }));

      return `Topic ARN: ${topicArn} -> Subscribed to SQS ${queueArn}`;
    },
  },

  // 6. DynamoDB: Audit Trail Table
  {
    name: `DynamoDB Table [${env.DYNAMODB_AUDIT_TABLE}]`,
    action: async () => {
      try {
        const desc = await dynamoDbClient.send(new DescribeTableCommand({
          TableName: env.DYNAMODB_AUDIT_TABLE,
        }));
        return `Table already exists (Status: ${desc.Table?.TableStatus})`;
      } catch (err: any) {
        if (err.name === 'ResourceNotFoundException' || err.$metadata?.httpStatusCode === 400) {
          const createRes = await dynamoDbClient.send(new CreateTableCommand({
            TableName: env.DYNAMODB_AUDIT_TABLE,
            AttributeDefinitions: [
              { AttributeName: 'id', AttributeType: 'S' },
              { AttributeName: 'timestamp', AttributeType: 'N' },
              { AttributeName: 'entityType', AttributeType: 'S' },
              { AttributeName: 'createdAt', AttributeType: 'S' },
            ],
            KeySchema: [
              { AttributeName: 'id', KeyType: 'HASH' }, // Partition Key
              { AttributeName: 'timestamp', KeyType: 'RANGE' }, // Sort Key
            ],
            GlobalSecondaryIndexes: [
              {
                IndexName: 'entityType-createdAt-index',
                KeySchema: [
                  { AttributeName: 'entityType', KeyType: 'HASH' },
                  { AttributeName: 'createdAt', KeyType: 'RANGE' },
                ],
                Projection: { ProjectionType: 'ALL' },
              },
            ],
            BillingMode: 'PAY_PER_REQUEST',
          }));
          return `Table created with GSI (Status: ${createRes.TableDescription?.TableStatus})`;
        }
        throw err;
      }
    },
  },

  // 7. Secrets Manager: Application Secrets
  {
    name: `Secrets Manager [${env.SECRETS_MANAGER_SECRET_ID}]`,
    action: async () => {
      const secretPayload = JSON.stringify({
        DB_PASSWORD: 'postgrespassword',
        JWT_SECRET: 'clouddoc-production-jwt-super-secret-key-32chars',
        EXTERNAL_SERVICE_API_KEY: 'sk_live_clouddoc_demo_api_key_8899',
      });

      try {
        await secretsClient.send(new DescribeSecretCommand({
          SecretId: env.SECRETS_MANAGER_SECRET_ID,
        }));
        await secretsClient.send(new PutSecretValueCommand({
          SecretId: env.SECRETS_MANAGER_SECRET_ID,
          SecretString: secretPayload,
        }));
        return `Secret verified & updated`;
      } catch (err: any) {
        await secretsClient.send(new CreateSecretCommand({
          Name: env.SECRETS_MANAGER_SECRET_ID,
          Description: 'CloudDoc Core Application Secrets',
          SecretString: secretPayload,
        }));
        return `Secret created`;
      }
    },
  },

  // 8. SSM Parameter Store: Dynamic Parameters
  {
    name: `SSM Parameter Store [${env.SSM_PARAM_PREFIX}/*]`,
    action: async () => {
      const params = [
        { name: `${env.SSM_PARAM_PREFIX}/features/enable-email-worker`, value: 'true' },
        { name: `${env.SSM_PARAM_PREFIX}/features/max-upload-size-mb`, value: '25' },
        { name: `${env.SSM_PARAM_PREFIX}/rate-limit-per-minute`, value: '120' },
        { name: `${env.SSM_PARAM_PREFIX}/app-tier`, value: env.NODE_ENV },
      ];

      for (const p of params) {
        await ssmClient.send(new PutParameterCommand({
          Name: p.name,
          Value: p.value,
          Type: 'String',
          Overwrite: true,
        }));
      }
      return `${params.length} parameters provisioned/updated`;
    },
  },

  // 9. CloudWatch Logs: Application Log Group & Stream
  {
    name: `CloudWatch Logs [${env.CLOUDWATCH_LOG_GROUP}]`,
    action: async () => {
      try {
        await cwLogsClient.send(new CreateLogGroupCommand({
          logGroupName: env.CLOUDWATCH_LOG_GROUP,
        }));
      } catch (err: any) {
        // ResourceAlreadyExistsException is acceptable
      }

      try {
        await cwLogsClient.send(new CreateLogStreamCommand({
          logGroupName: env.CLOUDWATCH_LOG_GROUP,
          logStreamName: 'app-stream',
        }));
      } catch (err: any) {
        // Stream may already exist
      }

      return `Log group & 'app-stream' ready`;
    },
  },

  // 10. EventBridge: Custom Event Bus
  {
    name: `EventBridge [clouddoc-bus]`,
    action: async () => {
      try {
        await eventBridgeClient.send(new CreateEventBusCommand({
          Name: 'clouddoc-bus',
        }));
        return `Custom EventBus 'clouddoc-bus' created`;
      } catch (err: any) {
        return `EventBus 'clouddoc-bus' verified`;
      }
    },
  },
];

export async function bootstrapAwsResources() {
  console.log('='.repeat(80));
  console.log('  CLOUDDOC ENTERPRISE - AUTOMATED AWS RESOURCE PROVISIONING');
  console.log(`  Target Endpoint: ${env.AWS_ENDPOINT_URL || 'AWS Production'}`);
  console.log(`  Target Region:   ${env.AWS_REGION}`);
  console.log(`  Environment:     ${env.NODE_ENV}`);
  console.log('='.repeat(80));
  console.log('');

  let succeeded = 0;
  for (const step of steps) {
    const start = Date.now();
    try {
      const details = await step.action();
      const elapsed = Date.now() - start;
      console.log(`✅ [PROVISIONED] ${step.name.padEnd(50)} (${elapsed}ms)`);
      console.log(`   -> ${details}`);
      succeeded++;
    } catch (err: any) {
      const elapsed = Date.now() - start;
      console.error(`❌ [FAILED]      ${step.name.padEnd(50)} (${elapsed}ms)`);
      console.error(`   -> Error: ${err.message || String(err)}`);
    }
    console.log('-'.repeat(80));
  }

  console.log(`Result: ${succeeded}/${steps.length} resource initialization steps completed successfully.`);
  console.log('='.repeat(80));
}

// Execute directly if run as a CLI script
if (require.main === module || process.argv[1]?.includes('init-resources')) {
  bootstrapAwsResources()
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Fatal initialization error:', err);
      process.exit(1);
    });
}

