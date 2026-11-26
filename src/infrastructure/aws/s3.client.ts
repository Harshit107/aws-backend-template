import { S3Client } from '@aws-sdk/client-s3';
import { getAwsClientConfig } from '../../config/aws.config';

let s3Instance: S3Client | null = null;

export function getS3Client(): S3Client {
  if (!s3Instance) {
    s3Instance = new S3Client(getAwsClientConfig({ forcePathStyle: true }));
  }
  return s3Instance;
}

