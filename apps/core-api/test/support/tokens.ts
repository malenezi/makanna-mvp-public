import { SignJWT, createLocalJWKSet, exportJWK, generateKeyPair, type JWK } from 'jose';
import { OidcTokenVerifier } from '../../src/modules/identity-access';

export const ISSUER = 'https://idp.makanna.invalid/realms/makanna';
export const AUDIENCE = 'makanna-api';

export interface TokenKit {
  verifier: OidcTokenVerifier;
  sign(
    claims: Record<string, unknown>,
    opts?: { expiresIn?: string; audience?: string; issuer?: string },
  ): Promise<string>;
  signWithOtherKey(claims: Record<string, unknown>): Promise<string>;
}

/** Synthetic signing keys generated per test run; mirrors Keycloak access-token claims. */
export async function tokenKit(): Promise<TokenKit> {
  const { publicKey, privateKey } = await generateKeyPair('RS256');
  const other = await generateKeyPair('RS256');
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'test', alg: 'RS256', use: 'sig' };
  const verifier = new OidcTokenVerifier(ISSUER, AUDIENCE, createLocalJWKSet({ keys: [jwk] }));
  type Key = Awaited<ReturnType<typeof generateKeyPair>>['privateKey'];
  const make = (
    key: Key,
    claims: Record<string, unknown>,
    o: { expiresIn?: string; audience?: string; issuer?: string } = {},
  ) =>
    new SignJWT(claims)
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setIssuer(o.issuer ?? ISSUER)
      .setAudience(o.audience ?? AUDIENCE)
      .setIssuedAt()
      .setExpirationTime(o.expiresIn ?? '5m')
      .sign(key);
  return {
    verifier,
    sign: (c, o) => make(privateKey, c, o),
    signWithOtherKey: (c) => make(other.privateKey, c),
  };
}

export const claims = (sub: string, roles: string[], establishmentId?: string) => ({
  sub,
  realm_access: { roles },
  ...(establishmentId ? { establishment_id: establishmentId } : {}),
});
