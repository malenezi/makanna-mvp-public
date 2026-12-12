import { Controller, HttpCode, Inject, Param, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import { Public } from '../../../common/auth/permission.decorator';
import { AppError, notFound, validationFailed } from '../../../common/errors';
import { HttpStatus } from '@nestjs/common';
import { OBJECT_STORAGE_PORT, type ObjectStoragePort } from '../application/ports';
import { DevFilesystemStorage } from '../infrastructure/dev-storage';

/**
 * Target of the development storage's signed upload URLs (stands in for an S3 presigned PUT). The token
 * itself is the authorization: key, content type, size limit and expiry are signed. 404 unless the
 * development adapter is active.
 */
@Controller('storage/dev-uploads')
export class DevUploadsController {
  constructor(@Inject(OBJECT_STORAGE_PORT) private readonly storage: ObjectStoragePort) {}

  @Put(':token')
  @HttpCode(204)
  @Public()
  async upload(@Param('token') token: string, @Req() req: Request): Promise<void> {
    if (!(this.storage instanceof DevFilesystemStorage) || token.length > 2000) throw notFound();
    const claim = this.storage.verifyUpload(token);
    if (!claim) throw notFound();
    const type = String(req.headers['content-type'] ?? '')
      .split(';')[0]!
      .trim();
    if (type !== claim.ct) throw validationFailed('Content type does not match the upload');
    const declared = Number(req.headers['content-length'] ?? 0);
    if (declared > claim.max) throw tooLarge();
    const chunks: Buffer[] = [];
    let size = 0;
    for await (const chunk of req as AsyncIterable<Buffer>) {
      size += chunk.length;
      if (size > claim.max) throw tooLarge();
      chunks.push(chunk);
    }
    if (size === 0) throw validationFailed('Empty upload');
    await this.storage.put(claim.k, Buffer.concat(chunks), claim.ct);
  }
}

const tooLarge = () =>
  new AppError('VALIDATION_FAILED', HttpStatus.PAYLOAD_TOO_LARGE, 'File too large');
