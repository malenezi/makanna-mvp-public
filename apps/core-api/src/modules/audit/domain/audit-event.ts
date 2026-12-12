/**
 * BR-08 audit event. Every state change, approval, override, consent event and admin action records
 * who (user and role), what, on which entity, in which establishment, and with which model version.
 * Time, sequence and hashes are set by the database, never by the caller (ADR-008).
 */
export interface AuditEventInput {
  actor: { id: string | null; role: string };
  action: string;
  entity: { type: string; id: string };
  establishmentId?: string | null;
  modelVersion?: string | null;
  requestId?: string | null;
  payload?: Record<string, unknown>;
}

export interface AuditRecord {
  chainSeq: number;
  hash: string;
  prevHash: string;
  occurredAt: Date;
}

/** `<entity>.<event>` in snake case, for example `invitation.accepted` or `consent.withdrawn`. */
export const ACTION_PATTERN = /^[a-z][a-z_]*(\.[a-z][a-z_]*)+$/;

/** Fields that must never be written to the audit payload (logs and audit carry no PII or CV text). */
export const FORBIDDEN_PAYLOAD_KEYS = [
  'password',
  'otp',
  'code',
  'token',
  'phone',
  'email',
  'nationalId',
  'national_id',
  'fullName',
  'name',
  'cvText',
  'cv_text',
] as const;

const PII_VALUE_PATTERNS = [
  /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i,
  /(?:\+?966|00966|0)?5\d{8}\b/,
  /\b[12]\d{9}\b/,
];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function findPii(value: unknown, path: string, out: string[], depth = 0): void {
  if (depth > 6) return;
  if (typeof value === 'string') {
    if (PII_VALUE_PATTERNS.some((re) => re.test(value)))
      out.push(`${path} looks like personal data`);
    return;
  }
  if (Array.isArray(value)) {
    value.forEach((v, i) => findPii(v, `${path}[${i}]`, out, depth + 1));
    return;
  }
  if (value && typeof value === 'object') {
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if ((FORBIDDEN_PAYLOAD_KEYS as readonly string[]).includes(k))
        out.push(`${path}.${k} is not allowed`);
      findPii(v, `${path}.${k}`, out, depth + 1);
    }
  }
}

/** Returns the list of problems; empty means the event may be written. */
export function validateAuditEvent(e: AuditEventInput): string[] {
  const errors: string[] = [];
  if (!ACTION_PATTERN.test(e.action)) errors.push('action must look like entity.event');
  if (!e.actor.role) errors.push('actor role is required');
  if (e.actor.id !== null && !UUID.test(e.actor.id)) errors.push('actor id must be a UUID or null');
  if (!e.entity.type || !e.entity.id) errors.push('entity type and id are required');
  if (e.establishmentId && !UUID.test(e.establishmentId))
    errors.push('establishment id must be a UUID');
  findPii(e.payload ?? {}, 'payload', errors);
  return errors;
}
