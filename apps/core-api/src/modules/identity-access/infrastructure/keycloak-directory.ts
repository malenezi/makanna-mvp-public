import { Logger } from '@nestjs/common';
import type { Role } from '../../../common/auth/request-context';
import type { IdentityDirectory } from '../application/ports';
import { contactHash, normalizeContact, type Channel } from '../domain/contact';

interface KeycloakSettings {
  baseUrl: string;
  realm: string;
  clientId: string;
  clientSecret: string;
}

interface KcUser {
  id: string;
  username: string;
  email?: string;
  emailVerified?: boolean;
  attributes?: Record<string, string[]>;
  [k: string]: unknown;
}

/**
 * Keycloak admin REST adapter (ADR-004) using the `makanna-core` service account. Contacts are sent to
 * Keycloak only because it delivers the sign-in codes; they are never logged here.
 */
export class KeycloakIdentityDirectory implements IdentityDirectory {
  private readonly log = new Logger('KeycloakIdentityDirectory');
  private token: { value: string; until: number } | undefined;

  constructor(
    private readonly s: KeycloakSettings,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  private get admin() {
    return `${this.s.baseUrl}/admin/realms/${this.s.realm}`;
  }

  private async accessToken(): Promise<string> {
    if (this.token && this.token.until > Date.now()) return this.token.value;
    const res = await this.fetchFn(
      `${this.s.baseUrl}/realms/${this.s.realm}/protocol/openid-connect/token`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          grant_type: 'client_credentials',
          client_id: this.s.clientId,
          client_secret: this.s.clientSecret,
        }),
      },
    );
    if (!res.ok) throw new Error(`identity directory: token request failed (${res.status})`);
    const body = (await res.json()) as { access_token: string; expires_in: number };
    this.token = {
      value: body.access_token,
      until: Date.now() + Math.max(0, body.expires_in - 30) * 1000,
    };
    return body.access_token;
  }

  private async call(path: string, init: RequestInit = {}): Promise<Response> {
    const res = await this.fetchFn(`${this.admin}${path}`, {
      ...init,
      headers: {
        authorization: `Bearer ${await this.accessToken()}`,
        'content-type': 'application/json',
        ...(init.headers ?? {}),
      },
    });
    if (!res.ok && res.status !== 404 && res.status !== 409) {
      throw new Error(`identity directory: ${init.method ?? 'GET'} failed (${res.status})`);
    }
    return res;
  }

  async ensureUser(channel: Channel, contact: string): Promise<void> {
    const q =
      channel === 'email'
        ? `email=${encodeURIComponent(contact)}&exact=true`
        : `username=${encodeURIComponent(contact)}&exact=true`;
    const found = (await (
      await this.call(`/users?${q}&briefRepresentation=true`)
    ).json()) as KcUser[];
    if (found.length > 0) return;
    const res = await this.call('/users', {
      method: 'POST',
      body: JSON.stringify(
        channel === 'email'
          ? { username: contact, email: contact, emailVerified: true, enabled: true }
          : { username: contact, enabled: true },
      ),
    });
    if (res.status === 409) return; // created concurrently
    this.log.log({ msg: 'identity account created for invitee', channel });
  }

  async contactHashesOf(userId: string): Promise<string[] | null> {
    const res = await this.call(`/users/${encodeURIComponent(userId)}`);
    if (res.status === 404) return [];
    const u = (await res.json()) as KcUser;
    const hashes: string[] = [];
    const phone = normalizeContact('sms', u.username);
    if (phone) hashes.push(contactHash(phone));
    const email = u.email && u.emailVerified ? normalizeContact('email', u.email) : null;
    if (email) hashes.push(contactHash(email));
    return hashes;
  }

  async grantRole(userId: string, role: Role, establishmentId: string | null): Promise<void> {
    const id = encodeURIComponent(userId);
    const roleRes = await this.call(`/roles/${encodeURIComponent(role)}`);
    if (roleRes.status === 404) throw new Error('identity directory: role missing in realm');
    const rep = (await roleRes.json()) as { id: string; name: string };
    await this.call(`/users/${id}/role-mappings/realm`, {
      method: 'POST',
      body: JSON.stringify([{ id: rep.id, name: rep.name }]),
    });
    if (establishmentId) {
      const user = (await (await this.call(`/users/${id}`)).json()) as KcUser;
      await this.call(`/users/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...user,
          attributes: { ...(user.attributes ?? {}), establishment_id: [establishmentId] },
        }),
      });
    }
    this.log.log({ msg: 'role granted in identity provider', role });
  }
}
