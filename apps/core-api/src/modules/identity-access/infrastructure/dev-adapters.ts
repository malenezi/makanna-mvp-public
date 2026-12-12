import { Logger } from '@nestjs/common';
import type { EmailPort, SmsPort } from '../../integration-ports';
import { invitationEmail, invitationSms } from '../application/invitation-messages';
import type { IdentityDirectory, InvitationSender } from '../application/ports';
import type { Channel } from '../domain/contact';

/** Delivers invitation links through the M14 messaging ports (development adapters until T-10-02). */
export class PortInvitationSender implements InvitationSender {
  constructor(
    private readonly sms: SmsPort,
    private readonly email: EmailPort,
  ) {}
  async send(m: Parameters<InvitationSender['send']>[0]): Promise<void> {
    if (m.channel === 'sms') {
      await this.sms.send({
        to: m.to,
        text: invitationSms(m.link, m.expiresAt),
        purpose: 'invitation',
      });
    } else {
      const { subject, text } = invitationEmail(m.link, m.role, m.expiresAt);
      await this.email.send({ to: m.to, subject, text, purpose: 'invitation' });
    }
  }
}

export class MemoryInvitationSender implements InvitationSender {
  readonly sent: Array<Parameters<InvitationSender['send']>[0]> = [];
  async send(m: Parameters<InvitationSender['send']>[0]): Promise<void> {
    this.sent.push(m);
  }
}

/**
 * Without Keycloak settings (local development and unit tests) grants are recorded in the platform only
 * and the invitee check cannot be made. Production refuses to start with this adapter.
 */
export class RecordOnlyIdentityDirectory implements IdentityDirectory {
  private readonly log = new Logger('IdentityDirectory');
  readonly grants: Array<{ userId: string; role: string; establishmentId: string | null }> = [];
  /** Test hook: known contact hashes per user. Users not listed are reported as unknown (null). */
  readonly contacts = new Map<string, string[]>();
  readonly ensured: Array<{ channel: Channel }> = [];
  async ensureUser(channel: Channel): Promise<void> {
    this.ensured.push({ channel });
  }
  async contactHashesOf(userId: string): Promise<string[] | null> {
    return this.contacts.get(userId) ?? null;
  }
  async grantRole(userId: string, role: string, establishmentId: string | null): Promise<void> {
    this.grants.push({ userId, role, establishmentId });
    this.log.log({ msg: 'role binding recorded; identity provider sync not configured', role });
  }
}
