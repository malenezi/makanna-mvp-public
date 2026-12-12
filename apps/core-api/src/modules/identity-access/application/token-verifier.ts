import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from 'jose';
import { isRole, type RequestContext } from '../../../common/auth/request-context';

export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');

export interface TokenVerifier {
  /** Returns the caller or throws if the token is missing, forged, expired or for another audience. */
  verify(token: string, requestId: string | null): Promise<RequestContext>;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** OIDC access tokens from Keycloak (ADR-004), verified against the realm's signing keys. */
export class OidcTokenVerifier implements TokenVerifier {
  constructor(
    private readonly issuer: string,
    private readonly audience: string,
    private readonly keys: JWTVerifyGetKey,
  ) {}

  static fromIssuer(issuer: string, audience: string, jwksUrl?: string): OidcTokenVerifier {
    const url = new URL(jwksUrl ?? `${issuer}/protocol/openid-connect/certs`);
    return new OidcTokenVerifier(issuer, audience, createRemoteJWKSet(url));
  }

  async verify(token: string, requestId: string | null): Promise<RequestContext> {
    const { payload } = await jwtVerify(token, this.keys, {
      issuer: this.issuer,
      audience: this.audience,
      algorithms: ['RS256', 'ES256'],
      clockTolerance: 5,
    });
    if (typeof payload.sub !== 'string' || !UUID.test(payload.sub)) throw new Error('bad subject');
    const realm = (payload as { realm_access?: { roles?: unknown[] } }).realm_access?.roles ?? [];
    const est = (payload as { establishment_id?: unknown }).establishment_id;
    if (est !== undefined && est !== null && (typeof est !== 'string' || !UUID.test(est))) {
      throw new Error('bad establishment claim');
    }
    return {
      userId: payload.sub,
      roles: realm.filter(isRole),
      establishmentId: typeof est === 'string' ? est : null,
      requestId,
    };
  }
}
