import { createHash } from 'node:crypto';
import {
  type CallHandler,
  type ExecutionContext,
  HttpStatus,
  Inject,
  Injectable,
  type NestInterceptor,
  SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { type Observable, catchError, from, mergeMap, of } from 'rxjs';
import { SQL, type Sql } from '../../db/database';
import { withContext } from '../../db/tenant';
import type { RequestContext } from '../auth/request-context';
import { AppError, validationFailed } from '../errors';

export const IDEMPOTENT_KEY = 'makanna:idempotent';
/** Marks a create or transition command: it honours the Idempotency-Key header (CLAUDE.md §7). */
export const Idempotent = () => SetMetadata(IDEMPOTENT_KEY, true);

const KEY = /^[A-Za-z0-9._:-]{8,128}$/;

interface Req {
  method: string;
  route?: { path?: string };
  originalUrl: string;
  body: unknown;
  headers: Record<string, string | string[] | undefined>;
  makannaCtx?: RequestContext;
}

type Begin = { kind: 'fresh' } | { kind: 'replay'; status: number; body: unknown };

/**
 * A repeated request with the same key and the same body returns the first response without running the
 * command again. The same key with a different body is refused. Keys are scoped to the user and kept 24 h.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(SQL) private readonly sql: Sql,
  ) {}

  intercept(ec: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (!this.reflector.get<boolean>(IDEMPOTENT_KEY, ec.getHandler())) return next.handle();
    const req = ec.switchToHttp().getRequest<Req>();
    const res = ec.switchToHttp().getResponse<{ setHeader(n: string, v: string): void }>();
    const header = req.headers['idempotency-key'];
    if (header === undefined) return next.handle();
    if (typeof header !== 'string' || !KEY.test(header))
      throw validationFailed('Invalid Idempotency-Key');
    const ctx = req.makannaCtx;
    if (!ctx) return next.handle();
    const path = req.originalUrl.split('?')[0]!;
    const hash = createHash('sha256')
      .update(`${req.method}\n${path}\n${JSON.stringify(req.body ?? null)}`)
      .digest('hex');
    const code = (this.reflector.get<number>('__httpCode__', ec.getHandler()) ??
      (req.method === 'POST' ? 201 : 200)) as number;
    const db = {
      userId: ctx.userId,
      role: ctx.roles[0] ?? 'invitee',
      establishmentId: ctx.establishmentId,
    };

    return from(this.begin(db, header, req.method, path, hash)).pipe(
      mergeMap((b) => {
        if (b.kind === 'replay') {
          res.setHeader('Idempotent-Replayed', 'true');
          return of(b.body);
        }
        return next.handle().pipe(
          mergeMap(async (body) => {
            await withContext(
              this.sql,
              db,
              (tx) => tx`UPDATE core.idempotency_keys
              SET state = 'completed', response_status = ${code}, response_body = ${tx.json((body ?? null) as never)}
              WHERE user_id = ${ctx.userId} AND key = ${header}`,
            );
            return body;
          }),
          catchError(async (err) => {
            // A failed command releases the key so the client can retry it.
            await withContext(
              this.sql,
              db,
              (tx) => tx`DELETE FROM core.idempotency_keys
              WHERE user_id = ${ctx.userId} AND key = ${header} AND state = 'in_progress'`,
            );
            throw err;
          }),
        );
      }),
    );
  }

  private begin(
    db: { userId: string; role: string; establishmentId: string | null },
    key: string,
    method: string,
    path: string,
    hash: string,
  ): Promise<Begin> {
    return withContext(this.sql, db, async (tx) => {
      await tx`DELETE FROM core.idempotency_keys WHERE user_id = ${db.userId} AND key = ${key} AND expires_at <= now()`;
      const inserted =
        await tx`INSERT INTO core.idempotency_keys (user_id, key, method, path, request_hash)
        VALUES (${db.userId}, ${key}, ${method}, ${path}, ${hash}) ON CONFLICT DO NOTHING RETURNING 1`;
      if (inserted.length) return { kind: 'fresh' } as const;
      const [row] = await tx<
        {
          request_hash: string;
          method: string;
          path: string;
          state: string;
          response_status: number | null;
          response_body: unknown;
        }[]
      >`
        SELECT request_hash, method, path, state, response_status, response_body FROM core.idempotency_keys
        WHERE user_id = ${db.userId} AND key = ${key}`;
      if (!row || row.request_hash !== hash || row.method !== method || row.path !== path) {
        throw new AppError(
          'IDEMPOTENCY_KEY_REUSED',
          HttpStatus.UNPROCESSABLE_ENTITY,
          'Idempotency-Key was used for a different request',
        );
      }
      if (row.state !== 'completed') {
        throw new AppError(
          'IDEMPOTENCY_IN_PROGRESS',
          HttpStatus.CONFLICT,
          'A request with this Idempotency-Key is in progress',
        );
      }
      return { kind: 'replay', status: row.response_status ?? 200, body: row.response_body };
    });
  }
}
