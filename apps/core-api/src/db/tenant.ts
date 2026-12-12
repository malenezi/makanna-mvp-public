import type { Sql, Tx } from './database';

/** Who is acting. Set on every transaction so row-level security can decide (ADR-005). */
export interface DbContext {
  userId: string | null;
  role: string;
  establishmentId: string | null;
}

/**
 * Runs fn in one transaction with the tenant context set locally (released at commit or rollback).
 * Every request and every worker job uses this; without it the policies return no rows.
 */
export async function withContext<T>(
  sql: Sql,
  ctx: DbContext,
  fn: (tx: Tx) => Promise<T>,
): Promise<T> {
  if (!ctx.role) throw new Error('database context needs a role');
  const result = await sql.begin(async (tx) => {
    await tx`SELECT set_config('app.user_id', ${ctx.userId ?? ''}, true),
                    set_config('app.role', ${ctx.role}, true),
                    set_config('app.establishment_id', ${ctx.establishmentId ?? ''}, true)`;
    return fn(tx);
  });
  return result as T;
}
