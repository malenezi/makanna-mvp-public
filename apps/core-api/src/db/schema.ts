import { pgSchema, uuid, text, timestamp, jsonb, bigserial } from 'drizzle-orm/pg-core';

/** Schemas per doc 05: core, ref, audit, reporting, outbox. Domain tables arrive with their modules (MS-1+). */
export const core = pgSchema('core');
export const ref = pgSchema('ref');
export const audit = pgSchema('audit');
export const reporting = pgSchema('reporting');
export const outbox = pgSchema('outbox');

/** BR-08: append-only audit log. UPDATE/DELETE are revoked from the app role in the migration. */
export const auditEvents = audit.table('events', {
  id: bigserial('id', { mode: 'bigint' }).primaryKey(),
  occurredAt: timestamp('occurred_at', { withTimezone: true }).notNull().defaultNow(),
  actorId: uuid('actor_id'),
  actorRole: text('actor_role').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  establishmentId: uuid('establishment_id'),
  payload: jsonb('payload').notNull().default({}),
});

export const outboxMessages = outbox.table('messages', {
  id: uuid('id').primaryKey().defaultRandom(),
  topic: text('topic').notNull(),
  payload: jsonb('payload').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  publishedAt: timestamp('published_at', { withTimezone: true }),
});
