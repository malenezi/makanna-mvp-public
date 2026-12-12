import { createHash, randomBytes } from 'node:crypto';
import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { AppError, forbidden, notFound, validationFailed } from '../../../common/errors';
import type { AppConfig } from '../../../config';
import { SQL, type Sql } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { addToOutbox } from '../../../common/outbox/outbox';
import { AuditWriter } from '../../audit';
import {
  type Channel,
  contactHash,
  contactHint,
  isSyntheticContact,
  normalizeContact,
} from '../domain/contact';
import { decideInvitation } from '../domain/invitation-policy';
import {
  type RequestContext,
  type Role,
  isRole,
  primaryRole,
} from '../../../common/auth/request-context';
import {
  IDENTITY_DIRECTORY,
  INVITATION_SENDER,
  type IdentityDirectory,
  type InvitationSender,
} from './ports';

export const APP_CONFIG = Symbol('APP_CONFIG');

export interface CreateInvitationInput {
  role: string;
  establishmentId?: string | null;
  channel: string;
  contact: string;
}

export interface InvitationView {
  id: string;
  role: Role;
  establishmentId: string | null;
  source: 'platform' | 'establishment';
  channel: Channel;
  contactHint: string;
  status: 'pending' | 'accepted' | 'revoked' | 'expired';
  expiresAt: string;
  createdAt: string;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const tokenHash = (t: string) => createHash('sha256').update(`invitation:${t}`).digest('hex');

const gone = (code: 'INVITATION_EXPIRED' | 'INVITATION_USED' | 'INVITATION_REVOKED') =>
  new AppError(code, HttpStatus.GONE, 'Invitation can no longer be used');

interface Row {
  id: string;
  role: Role;
  establishment_id: string | null;
  source: 'platform' | 'establishment';
  channel: Channel;
  contact_hint: string;
  status: 'pending' | 'accepted' | 'revoked';
  expires_at: Date;
  created_at: Date;
}

const view = (r: Row): InvitationView => ({
  id: r.id,
  role: r.role,
  establishmentId: r.establishment_id,
  source: r.source,
  channel: r.channel,
  contactHint: r.contact_hint,
  status: r.status === 'pending' && r.expires_at.getTime() <= Date.now() ? 'expired' : r.status,
  expiresAt: r.expires_at.toISOString(),
  createdAt: r.created_at.toISOString(),
});

/** T-03-10: invitations create, list, revoke, preview and accept. Every state change is audited (BR-08). */
@Injectable()
export class InvitationService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(INVITATION_SENDER) private readonly sender: InvitationSender,
    @Inject(IDENTITY_DIRECTORY) private readonly directory: IdentityDirectory,
    @Inject(APP_CONFIG) private readonly cfg: AppConfig,
  ) {}

  private dbCtx(ctx: RequestContext) {
    return { userId: ctx.userId, role: primaryRole(ctx), establishmentId: ctx.establishmentId };
  }

  async create(ctx: RequestContext, input: CreateInvitationInput): Promise<InvitationView> {
    if (!isRole(input.role)) throw validationFailed('Unknown role');
    if (input.channel !== 'email' && input.channel !== 'sms')
      throw validationFailed('Unknown channel');
    if (input.establishmentId && !UUID.test(input.establishmentId))
      throw validationFailed('Invalid establishment');
    const contact = normalizeContact(input.channel, String(input.contact ?? ''));
    if (!contact) throw validationFailed('Invalid contact');
    if (this.cfg.invitations.syntheticOnly && !isSyntheticContact(input.channel, contact)) {
      throw validationFailed(
        'Invitations are limited to synthetic test contacts until OD-21 is decided',
      );
    }
    const decision = decideInvitation(
      { roles: ctx.roles, establishmentId: ctx.establishmentId },
      { role: input.role, establishmentId: input.establishmentId ?? null },
      this.cfg.invitations.seekerSources,
    );
    if (!decision.ok) throw forbidden();
    const token = randomBytes(32).toString('base64url');
    const expiresAt = new Date(Date.now() + this.cfg.invitations.ttlHours * 3600_000);
    const role = input.role;
    const channel = input.channel;
    const created = await withContext(this.sql, this.dbCtx(ctx), async (tx) => {
      if (decision.establishmentId) {
        const [est] =
          await tx`SELECT 1 FROM core.establishments WHERE id = ${decision.establishmentId}`;
        if (!est) throw notFound();
      }
      const [row] = await tx<Row[]>`INSERT INTO core.invitations
          (establishment_id, role, source, invited_by, invited_by_role, channel, contact_hash, contact_hint, token_hash, expires_at)
        VALUES (${decision.establishmentId}, ${role}, ${decision.source}, ${ctx.userId}, ${primaryRole(ctx)},
          ${channel}, ${contactHash(contact)}, ${contactHint(channel, contact)}, ${tokenHash(token)}, ${expiresAt})
        RETURNING id, role, establishment_id, source, channel, contact_hint, status, expires_at, created_at`;
      await this.audit.write(tx, {
        actor: { id: ctx.userId, role: primaryRole(ctx) },
        action: 'invitation.created',
        entity: { type: 'invitation', id: row!.id },
        establishmentId: decision.establishmentId,
        requestId: ctx.requestId,
        payload: { role, source: decision.source, channel, expiresAt: expiresAt.toISOString() },
      });
      await addToOutbox(tx, {
        topic: 'invitation.created',
        payload: { invitationId: row!.id, role, source: decision.source },
        establishmentId: decision.establishmentId,
      });
      return row!;
    });
    // After commit: a failure leaves a pending invitation that can be revoked and re-sent.
    await this.directory.ensureUser(channel, contact);
    await this.sender.send({
      channel,
      to: contact,
      link: `${this.cfg.webBaseUrl}/ar/invitation/${token}`,
      role,
      expiresAt,
    });
    return view(created);
  }

  async list(ctx: RequestContext): Promise<InvitationView[]> {
    const rows = await withContext(
      this.sql,
      this.dbCtx(ctx),
      (tx) => tx<Row[]>`
      SELECT id, role, establishment_id, source, channel, contact_hint, status, expires_at, created_at
      FROM core.invitations ORDER BY created_at DESC LIMIT 200`,
    );
    return rows.map(view);
  }

  async revoke(ctx: RequestContext, id: string): Promise<InvitationView> {
    return withContext(this.sql, this.dbCtx(ctx), async (tx) => {
      const [row] = await tx<
        Row[]
      >`UPDATE core.invitations SET status = 'revoked', revoked_at = now()
        WHERE id = ${id} AND status = 'pending'
        RETURNING id, role, establishment_id, source, channel, contact_hint, status, expires_at, created_at`;
      if (!row) {
        const [exists] = await tx`SELECT status FROM core.invitations WHERE id = ${id}`;
        if (!exists) throw notFound();
        throw new AppError(
          'CONFLICT',
          HttpStatus.CONFLICT,
          'Only pending invitations can be revoked',
        );
      }
      await this.audit.write(tx, {
        actor: { id: ctx.userId, role: primaryRole(ctx) },
        action: 'invitation.revoked',
        entity: { type: 'invitation', id },
        establishmentId: row.establishment_id,
        requestId: ctx.requestId,
      });
      return view(row);
    });
  }

  /** SH-05 before sign-in: role and establishment name only. Unknown tokens are 404. */
  async preview(token: string) {
    const rows = await this.sql<
      {
        role: Role;
        establishment_name_ar: string | null;
        establishment_name_en: string | null;
        state: string;
        expires_at: Date;
      }[]
    >`SELECT * FROM core.invitation_preview(${tokenHash(token)})`;
    const r = rows[0];
    if (!r) throw notFound();
    return {
      role: r.role,
      establishmentName: r.establishment_name_ar
        ? { ar: r.establishment_name_ar, en: r.establishment_name_en }
        : null,
      state: r.state,
      expiresAt: r.expires_at.toISOString(),
    };
  }

  /** Binds the invited role to the signed-in user. Single use; expired, used and revoked tokens are refused. */
  async accept(ctx: RequestContext, token: string) {
    // The person accepting must own the contact the invitation was sent to; a forwarded link is refused
    // as if it did not exist. Null means the directory cannot tell (development without Keycloak).
    const contacts = await this.directory.contactHashesOf(ctx.userId);
    const result = await withContext(
      this.sql,
      { userId: ctx.userId, role: 'invitee', establishmentId: null },
      async (tx) => {
        const [r] = await tx<
          {
            outcome: string;
            invitation_id: string | null;
            role: Role | null;
            establishment_id: string | null;
            source: string | null;
          }[]
        >`SELECT * FROM core.accept_invitation(${tokenHash(token)}, ${ctx.userId}, ${contacts}::text[])`;
        if (r!.outcome === 'mismatch') {
          await this.audit.write(tx, {
            actor: { id: ctx.userId, role: 'invitee' },
            action: 'invitation.acceptance_refused',
            entity: { type: 'invitation', id: r!.invitation_id! },
            establishmentId: r!.establishment_id,
            requestId: ctx.requestId,
            payload: { reason: 'contact_mismatch' },
          });
        }
        if (r!.outcome === 'accepted') {
          await this.audit.write(tx, {
            actor: { id: ctx.userId, role: 'invitee' },
            action: 'invitation.accepted',
            entity: { type: 'invitation', id: r!.invitation_id! },
            establishmentId: r!.establishment_id,
            requestId: ctx.requestId,
            payload: { role: r!.role, source: r!.source },
          });
          await addToOutbox(tx, {
            topic: 'invitation.accepted',
            payload: { invitationId: r!.invitation_id, userId: ctx.userId, role: r!.role },
            establishmentId: r!.establishment_id,
          });
        }
        return r!;
      },
    );
    switch (result.outcome) {
      case 'invalid':
      case 'mismatch':
        throw notFound();
      case 'expired':
        throw gone('INVITATION_EXPIRED');
      case 'used':
        throw gone('INVITATION_USED');
      case 'revoked':
        throw gone('INVITATION_REVOKED');
    }
    const role = result.role!;
    const establishmentId = role === 'seeker' ? null : result.establishment_id;
    await this.directory.grantRole(ctx.userId, role, establishmentId);
    return { role, establishmentId };
  }
}
