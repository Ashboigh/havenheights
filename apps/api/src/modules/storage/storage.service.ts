import { randomUUID } from 'node:crypto';

import { Injectable } from '@nestjs/common';

export interface SignedUpload {
  key: string;
  uploadUrl: string;
  publicUrl: string;
  method: 'PUT';
  headers: Record<string, string>;
}

@Injectable()
export class StorageService {
  createSignedUpload(fileName: string, contentType: string): SignedUpload {
    const safe = fileName.replace(/[^a-zA-Z0-9._-]+/g, '-').toLowerCase();
    const key = `uploads/${randomUUID()}-${safe}`;
    const base = process.env.STORAGE_PUBLIC_BASE_URL || 'http://localhost:3001/v1/uploads/local';
    return {
      key,
      uploadUrl: `${base}/${encodeURIComponent(key)}?upload=1`,
      publicUrl: `${base.replace(/\/uploads\/local$/, '')}/files/${key}`,
      method: 'PUT',
      headers: { 'content-type': contentType },
    };
  }
}
