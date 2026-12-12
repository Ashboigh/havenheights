import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';
import { PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import type { AppConfig } from '../../config/app-config';

export interface SignedUpload {
  key: string;
  uploadUrl: string;
  publicUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
}

@Injectable()
export class StorageService {
  private readonly s3: S3Client | null;

  constructor(private readonly config: AppConfig) {
    this.s3 =
      config.STORAGE_DRIVER === 's3' && config.S3_BUCKET
        ? new S3Client({
            region: config.S3_REGION ?? 'us-east-1',
            endpoint: config.S3_ENDPOINT || undefined,
            forcePathStyle: !!config.S3_ENDPOINT,
          })
        : null;
  }

  async createSignedUpload(fileName: string, contentType: string): Promise<SignedUpload> {
    const safe = fileName.replace(/[^a-zA-Z0-9._-]+/g, '-').toLowerCase();
    const key = `uploads/${randomUUID()}-${safe}`;
    if (this.s3 && this.config.S3_BUCKET) {
      const cmd = new PutObjectCommand({
        Bucket: this.config.S3_BUCKET,
        Key: key,
        ContentType: contentType,
      });
      const uploadUrl = await getSignedUrl(this.s3, cmd, { expiresIn: 900 });
      const base =
        this.config.STORAGE_PUBLIC_BASE_URL || `https://${this.config.S3_BUCKET}.s3.amazonaws.com`;
      return {
        key,
        uploadUrl,
        publicUrl: `${base}/${key}`,
        method: 'PUT',
        headers: { 'content-type': contentType },
      };
    }
    const base = this.config.STORAGE_PUBLIC_BASE_URL || 'http://localhost:3001/v1/uploads/local';
    return {
      key,
      uploadUrl: `${base}/${encodeURIComponent(key)}?upload=1`,
      publicUrl: `${base.replace(/\/uploads\/local$/, '')}/files/${key}`,
      method: 'PUT',
      headers: { 'content-type': contentType },
    };
  }
}
