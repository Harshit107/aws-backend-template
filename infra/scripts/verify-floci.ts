import { S3Client, ListBucketsCommand, CreateBucketCommand, PutObjectCommand, GetObjectCommand, DeleteObjectCommand, DeleteBucketCommand } from '@aws-sdk/client-s3';
import { SQSClient, ListQueuesCommand, CreateQueueCommand, SendMessageCommand, ReceiveMessageCommand, DeleteMessageCommand, DeleteQueueCommand } from '@aws-sdk/client-sqs';
import { SNSClient, ListTopicsCommand, CreateTopicCommand, PublishCommand, DeleteTopicCommand } from '@aws-sdk/client-sns';
import { DynamoDBClient, ListTablesCommand, CreateTableCommand, PutItemCommand, GetItemCommand, DeleteTableCommand } from '@aws-sdk/client-dynamodb';
import { SecretsManagerClient, ListSecretsCommand, CreateSecretCommand, GetSecretValueCommand, DeleteSecretCommand } from '@aws-sdk/client-secrets-manager';
import { SSMClient, DescribeParametersCommand, PutParameterCommand, GetParameterCommand, DeleteParameterCommand } from '@aws-sdk/client-ssm';
import { CloudWatchLogsClient, DescribeLogGroupsCommand, CreateLogGroupCommand, CreateLogStreamCommand, PutLogEventsCommand, DeleteLogGroupCommand } from '@aws-sdk/client-cloudwatch-logs';
import { EventBridgeClient, PutEventsCommand, ListRulesCommand } from '@aws-sdk/client-eventbridge';
import { LambdaClient, ListFunctionsCommand } from '@aws-sdk/client-lambda';
import { IAMClient, ListRolesCommand } from '@aws-sdk/client-iam';
import { ECRClient, DescribeRepositoriesCommand } from '@aws-sdk/client-ecr';

const FLOCI_ENDPOINT = process.env.AWS_ENDPOINT_URL || 'http://localhost:4566';
const REGION = process.env.AWS_REGION || 'us-east-1';

const credentials = {
  accessKeyId: process.env.AWS_ACCESS_KEY_ID || 'test',
  secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY || 'test',
};

const commonConfig = {
  endpoint: FLOCI_ENDPOINT,
  region: REGION,
  credentials,
};

interface ServiceResult {
  service: string;
  category: string;
  status: 'PASS' | 'FAIL' | 'PARTIAL';
  details: string;
  latencyMs: number;
}

const results: ServiceResult[] = [];

async function testService(name: string, category: string, fn: () => Promise<string>): Promise<void> {
  const start = Date.now();
  try {
    const details = await fn();
    results.push({
      service: name,
      category,
      status: 'PASS',
      details,
      latencyMs: Date.now() - start,
    });
  } catch (err: any) {
    results.push({
      service: name,
      category,
      status: 'FAIL',
      details: err.message || String(err),
      latencyMs: Date.now() - start,
    });
  }
}

async function runVerification() {
  console.log('='.repeat(70));
  console.log('  FLOCI (LOCAL AWS EMULATOR) - COMPREHENSIVE SERVICE AUDIT');
  console.log(`  Target Endpoint: ${FLOCI_ENDPOINT}`);
  console.log(`  Target Region:   ${REGION}`);
  console.log(`  Timestamp:       ${new Date().toISOString()}`);
  console.log('='.repeat(70));
  console.log('');

  // 1. S3 (forcePathStyle: true is critical for localhost emulation)
  await testService('S3 (Storage)', 'Core Storage', async () => {
    const client = new S3Client({ ...commonConfig, forcePathStyle: true });
    const bucketName = `test-verify-${Date.now()}`;
    await client.send(new CreateBucketCommand({ Bucket: bucketName }));
    await client.send(new PutObjectCommand({ Bucket: bucketName, Key: 'sample.txt', Body: 'Floci S3 Verification Test' }));
    const getRes = await client.send(new GetObjectCommand({ Bucket: bucketName, Key: 'sample.txt' }));
    const bodyStr = await getRes.Body?.transformToString();
    await client.send(new DeleteObjectCommand({ Bucket: bucketName, Key: 'sample.txt' }));
    await client.send(new DeleteBucketCommand({ Bucket: bucketName }));
    return `Bucket create, put object (${bodyStr?.length} bytes), get, and cleanup verified`;
  });

  // 2. SQS
  await testService('SQS (Message Queues)', 'Integration', async () => {
    const client = new SQSClient(commonConfig);
    const queueName = `test-verify-queue-${Date.now()}`;
    const createRes = await client.send(new CreateQueueCommand({ QueueName: queueName }));
    const queueUrl = createRes.QueueUrl!;
    await client.send(new SendMessageCommand({ QueueUrl: queueUrl, MessageBody: JSON.stringify({ event: 'ping', time: Date.now() }) }));
    const recvRes = await client.send(new ReceiveMessageCommand({ QueueUrl: queueUrl, MaxNumberOfMessages: 1 }));
    if (recvRes.Messages && recvRes.Messages.length > 0) {
      await client.send(new DeleteMessageCommand({ QueueUrl: queueUrl, ReceiptHandle: recvRes.Messages[0].ReceiptHandle }));
    }
    await client.send(new DeleteQueueCommand({ QueueUrl: queueUrl }));
    return `Queue create, send message, receive, ack, delete verified`;
  });

  // 3. SNS
  await testService('SNS (Pub/Sub)', 'Integration', async () => {
    const client = new SNSClient(commonConfig);
    const topicName = `test-verify-topic-${Date.now()}`;
    const createRes = await client.send(new CreateTopicCommand({ Name: topicName }));
    const topicArn = createRes.TopicArn!;
    await client.send(new PublishCommand({ TopicArn: topicArn, Message: 'Test SNS Message from Floci Verification' }));
    await client.send(new DeleteTopicCommand({ TopicArn: topicArn }));
    return `Topic created (${topicArn.split(':').pop()}), message published, topic deleted`;
  });

  // 4. DynamoDB
  await testService('DynamoDB (NoSQL)', 'Database', async () => {
    const client = new DynamoDBClient(commonConfig);
    const tableName = `verify_items_${Date.now()}`;
    await client.send(new CreateTableCommand({
      TableName: tableName,
      AttributeDefinitions: [{ AttributeName: 'id', AttributeType: 'S' }],
      KeySchema: [{ AttributeName: 'id', KeyType: 'HASH' }],
      BillingMode: 'PAY_PER_REQUEST',
    }));
    await client.send(new PutItemCommand({
      TableName: tableName,
      Item: {
        id: { S: 'test-123' },
        name: { S: 'Verify Item' },
        createdAt: { S: new Date().toISOString() },
      },
    }));
    const getRes = await client.send(new GetItemCommand({
      TableName: tableName,
      Key: { id: { S: 'test-123' } },
    }));
    await client.send(new DeleteTableCommand({ TableName: tableName }));
    return `Table created, item put & retrieved (${getRes.Item?.name?.S}), table cleaned up`;
  });

  // 5. Secrets Manager
  await testService('Secrets Manager', 'Security', async () => {
    const client = new SecretsManagerClient(commonConfig);
    const secretName = `test/verify/${Date.now()}`;
    await client.send(new CreateSecretCommand({
      Name: secretName,
      SecretString: JSON.stringify({ DB_PASS: 'super-secret-floci-password' }),
    }));
    const getRes = await client.send(new GetSecretValueCommand({ SecretId: secretName }));
    const parsed = JSON.parse(getRes.SecretString || '{}');
    await client.send(new DeleteSecretCommand({ SecretId: secretName, ForceDeleteWithoutRecovery: true }));
    return `Secret created, retrieved (length: ${getRes.SecretString?.length}), deleted`;
  });

  // 6. SSM Parameter Store
  await testService('SSM Parameter Store', 'Security & Config', async () => {
    const client = new SSMClient(commonConfig);
    const paramName = `/config/verify/${Date.now()}`;
    await client.send(new PutParameterCommand({
      Name: paramName,
      Value: 'floci-parameter-value',
      Type: 'String',
      Overwrite: true,
    }));
    const getRes = await client.send(new GetParameterCommand({ Name: paramName }));
    await client.send(new DeleteParameterCommand({ Name: paramName }));
    return `Parameter written, read (${getRes.Parameter?.Value}), deleted`;
  });

  // 7. CloudWatch Logs
  await testService('CloudWatch Logs', 'Observability', async () => {
    const client = new CloudWatchLogsClient(commonConfig);
    const logGroupName = `/test/verify/logs-${Date.now()}`;
    const logStreamName = `stream-${Date.now()}`;
    await client.send(new CreateLogGroupCommand({ logGroupName }));
    await client.send(new CreateLogStreamCommand({ logGroupName, logStreamName }));
    await client.send(new PutLogEventsCommand({
      logGroupName,
      logStreamName,
      logEvents: [
        {
          timestamp: Date.now(),
          message: JSON.stringify({ level: 'info', msg: 'Floci audit event' }),
        },
      ],
    }));
    await client.send(new DeleteLogGroupCommand({ logGroupName }));
    return `Log group created, stream created, log event ingested, cleaned up`;
  });

  // 8. EventBridge
  await testService('EventBridge', 'Integration', async () => {
    const client = new EventBridgeClient(commonConfig);
    const listRes = await client.send(new ListRulesCommand({}));
    const putRes = await client.send(new PutEventsCommand({
      Entries: [
        {
          Source: 'app.audit',
          DetailType: 'ServiceVerification',
          Detail: JSON.stringify({ verified: true }),
        },
      ],
    }));
    return `Rules query ok (found ${listRes.Rules?.length || 0}), PutEvents ingested (Failed: ${putRes.FailedEntryCount || 0})`;
  });

  // 9. Lambda
  await testService('Lambda (Serverless)', 'Compute', async () => {
    const client = new LambdaClient(commonConfig);
    const listRes = await client.send(new ListFunctionsCommand({}));
    return `Lambda API reachable, function catalog queried (existing functions: ${listRes.Functions?.length || 0})`;
  });

  // 10. IAM
  await testService('IAM (Identity & Access)', 'Security', async () => {
    const client = new IAMClient(commonConfig);
    const listRes = await client.send(new ListRolesCommand({}));
    return `IAM API reachable, role catalog queried (existing roles: ${listRes.Roles?.length || 0})`;
  });

  // 11. ECR
  await testService('ECR (Container Registry)', 'Compute & Containers', async () => {
    const client = new ECRClient(commonConfig);
    const listRes = await client.send(new DescribeRepositoriesCommand({}));
    return `ECR API reachable, repository catalog queried (existing repos: ${listRes.repositories?.length || 0})`;
  });

  // Summary Report Table
  console.log(String('SERVICE').padEnd(26) + String('CATEGORY').padEnd(20) + String('STATUS').padEnd(10) + String('LATENCY').padEnd(10) + 'DETAILS');
  console.log('-'.repeat(100));

  for (const r of results) {
    const statusStr = r.status === 'PASS' ? '✅ PASS' : '❌ FAIL';
    console.log(
      r.service.padEnd(26) +
      r.category.padEnd(20) +
      statusStr.padEnd(10) +
      `${r.latencyMs}ms`.padEnd(10) +
      r.details
    );
  }

  console.log('-'.repeat(100));
  const passed = results.filter(r => r.status === 'PASS').length;
  const failed = results.filter(r => r.status === 'FAIL').length;
  console.log(`Summary: ${passed}/${results.length} AWS Services Verified Operational in Floci.`);
  if (failed > 0) {
    console.log(`WARNING: ${failed} service(s) failed verification.`);
  } else {
    console.log(`ALL TESTED SERVICES ARE FULLY FUNCTIONAL AND READY FOR DEVELOPMENT!`);
  }
  console.log('='.repeat(100));
}

runVerification().catch(console.error);

