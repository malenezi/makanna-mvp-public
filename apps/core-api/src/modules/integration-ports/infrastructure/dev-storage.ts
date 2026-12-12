import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import type { ObjectStoragePort, PortHealth, PresignedUpload } from '../application/ports';

interface UploadClaim {
  k: string; // object key
  ct: string; // content type
  max: number; // bytes
  exp: number; // unix seconds
}

const KEY = /^[a-z0-9][a-z0-9/_-]{0,200}$/;

/**
 * Development object storage: a local folder plus upload URLs signed with HMAC, which mimic S3 presigned
 * PUTs (key, content type, size limit, expiry). Synthetic data only; production refuses this adapter.
 */
export class DevFilesystemStorage implements ObjectStoragePort {
  private readonly root: string;
  private readonly secret: Buffer;

  constructor(
    dir: string,
    private readonly publicBaseUrl: string,
    secret?: string,
  ) {
    this.root = resolve(dir);
    this.secret = secret ? Buffer.from(secret, 'utf8') : randomBytes(32);
  }

  private path(key: string): string {
    if (!KEY.test(key) || key.includes('..')) throw new Error('invalid object key');
    const p = resolve(this.root, key);
    if (!p.startsWith(this.root + sep)) throw new Error('invalid object key');
    return p;
  }

  async put(key: string, body: Uint8Array, contentType: string): Promise<void> {
    const p = this.path(key);
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, body);
    await writeFile(`${p}.meta.json`, JSON.stringify({ contentType }), 'utf8');
  }

  async get(key: string): Promise<Uint8Array | null> {
    try {
      return new Uint8Array(await readFile(this.path(key)));
    } catch {
      return null;
    }
  }

  async delete(key: string): Promise<void> {
    const p = this.path(key);
    await rm(p, { force: true });
    await rm(`${p}.meta.json`, { force: true });
  }

  async stat(key: string): Promise<{ size: number; contentType: string | null } | null> {
    try {
      const p = this.path(key);
      const s = await stat(p);
      const meta = JSON.parse(await readFile(`${p}.meta.json`, 'utf8')) as { contentType?: string };
      return { size: s.size, contentType: meta.contentType ?? null };
    } catch {
      return null;
    }
  }

  private sign(payload: string): string {
    return createHmac('sha256', this.secret).update(payload).digest('base64url');
  }

  async presignUpload(
    key: string,
    c: { contentType: string; maxBytes: number; ttlSeconds: number },
  ): Promise<PresignedUpload> {
    this.path(key);
    const exp = Math.floor(Date.now() / 1000) + c.ttlSeconds;
    const payload = Buffer.from(
      JSON.stringify({ k: key, ct: c.contentType, max: c.maxBytes, exp } satisfies UploadClaim),
    ).toString('base64url');
    const token = `${payload}.${this.sign(payload)}`;
    return {
      url: `${this.publicBaseUrl}/api/v1/storage/dev-uploads/${token}`,
      method: 'PUT',
      headers: { 'Content-Type': c.contentType },
      expiresAt: new Date(exp * 1000),
    };
  }

  /** Checks a signed upload token; null when forged, malformed or expired. */
  verifyUpload(token: string): UploadClaim | null {
    const [payload, sig] = token.split('.');
    if (!payload || !sig) return null;
    const expected = Buffer.from(this.sign(payload));
    const given = Buffer.from(sig);
    if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
    try {
      const claim = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as UploadClaim;
      if (claim.exp < Math.floor(Date.now() / 1000)) return null;
      return claim;
    } catch {
      return null;
    }
  }

  async health(): Promise<PortHealth> {
    return { port: 'object-storage', adapter: 'dev-filesystem', status: 'development' };
  }
}
