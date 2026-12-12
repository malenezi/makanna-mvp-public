import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

/**
 * Column encryption for personal identifiers (N9, doc 04: `core.person_identity`). Each value is sealed
 * with AES-256-GCM and bound to its place (table, column, owner) through the additional data, so a value
 * copied into another row does not decrypt. The key comes from a KeyProvider: a local key here (T-04-07
 * stub); the provider KMS with envelope keys and rotation replaces it in T-11-03 (blocked on hosting).
 */
export interface KeyProvider {
  /** Identifier stored with each value so rotation can find the key that sealed it. */
  readonly currentKeyId: string;
  key(id: string): Buffer;
}

export class LocalKeyProvider implements KeyProvider {
  readonly currentKeyId: string;
  private readonly keys: Map<string, Buffer>;

  constructor(keys: Record<string, Buffer>, current: string) {
    for (const [id, k] of Object.entries(keys))
      if (k.length !== 32) throw new Error(`key ${id} must be 32 bytes`);
    if (!keys[current]) throw new Error(`current key ${current} is missing`);
    this.keys = new Map(Object.entries(keys));
    this.currentKeyId = current;
  }

  key(id: string): Buffer {
    const k = this.keys.get(id);
    if (!k) throw new Error(`unknown encryption key ${id}`);
    return k;
  }
}

const VERSION = 1;

export class FieldCipher {
  constructor(private readonly keys: KeyProvider) {}

  seal(plaintext: string, aad: string): Buffer {
    const keyId = Buffer.from(this.keys.currentKeyId, 'utf8');
    if (keyId.length > 255) throw new Error('key id too long');
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', this.keys.key(this.keys.currentKeyId), iv);
    c.setAAD(Buffer.from(aad, 'utf8'));
    const body = Buffer.concat([c.update(plaintext, 'utf8'), c.final()]);
    return Buffer.concat([Buffer.from([VERSION, keyId.length]), keyId, iv, c.getAuthTag(), body]);
  }

  open(sealed: Buffer, aad: string): string {
    if (sealed[0] !== VERSION) throw new Error('unknown sealed value version');
    const n = sealed[1]!;
    const keyId = sealed.subarray(2, 2 + n).toString('utf8');
    const iv = sealed.subarray(2 + n, 14 + n);
    const tag = sealed.subarray(14 + n, 30 + n);
    const d = createDecipheriv('aes-256-gcm', this.keys.key(keyId), iv);
    d.setAAD(Buffer.from(aad, 'utf8'));
    d.setAuthTag(tag);
    return Buffer.concat([d.update(sealed.subarray(30 + n)), d.final()]).toString('utf8');
  }

  keyIdOf(sealed: Buffer): string {
    return sealed.subarray(2, 2 + sealed[1]!).toString('utf8');
  }
}

/**
 * Local key from `FIELD_ENCRYPTION_KEY` (base64, 32 bytes). Outside production a missing key yields an
 * ephemeral one (data sealed with it is unreadable after a restart, which suits synthetic data only).
 * Production refuses the local provider altogether: T-11-03 must connect the provider KMS first.
 */
export function localKeyProviderFromEnv(env: NodeJS.ProcessEnv, production: boolean): KeyProvider {
  if (production) throw new Error('Provider KMS not configured (T-11-03); local keys are refused');
  const raw = env.FIELD_ENCRYPTION_KEY;
  const key = raw ? Buffer.from(raw, 'base64') : randomBytes(32);
  return new LocalKeyProvider(
    { [env.FIELD_ENCRYPTION_KEY_ID || 'local-1']: key },
    env.FIELD_ENCRYPTION_KEY_ID || 'local-1',
  );
}
