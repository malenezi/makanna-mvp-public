import { randomBytes } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  FieldCipher,
  LocalKeyProvider,
  localKeyProviderFromEnv,
} from '../src/common/crypto/field-cipher';

const k1 = randomBytes(32);
const k2 = randomBytes(32);

describe('field encryption (N9, T-04-07 local key stub)', () => {
  const cipher = new FieldCipher(new LocalKeyProvider({ a: k1 }, 'a'));

  it('round-trips Arabic text and never stores the plaintext', () => {
    const sealed = cipher.seal('سارة التجريبية', 'person_identity:full_name:u1');
    expect(sealed.toString('utf8')).not.toContain('سارة');
    expect(cipher.open(sealed, 'person_identity:full_name:u1')).toBe('سارة التجريبية');
  });

  it('uses a fresh nonce each time', () => {
    expect(cipher.seal('x', 'a').equals(cipher.seal('x', 'a'))).toBe(false);
  });

  it('refuses a value moved to another row or column, or tampered with', () => {
    const sealed = cipher.seal('sara@example.test', 'person_identity:email:u1');
    expect(() => cipher.open(sealed, 'person_identity:email:u2')).toThrow();
    expect(() => cipher.open(sealed, 'person_identity:full_name:u1')).toThrow();
    const bad = Buffer.from(sealed);
    bad[bad.length - 1]! ^= 1;
    expect(() => cipher.open(bad, 'person_identity:email:u1')).toThrow();
  });

  it('opens values sealed with an older key after rotation', () => {
    const old = cipher.seal('قيمة', 'x');
    const rotated = new FieldCipher(new LocalKeyProvider({ a: k1, b: k2 }, 'b'));
    expect(rotated.open(old, 'x')).toBe('قيمة');
    expect(rotated.keyIdOf(rotated.seal('قيمة', 'x'))).toBe('b');
  });

  it('refuses local keys in production and bad key sizes', () => {
    expect(() => localKeyProviderFromEnv({}, true)).toThrow(/T-11-03/);
    expect(() => new LocalKeyProvider({ a: randomBytes(16) }, 'a')).toThrow(/32 bytes/);
  });
});
