import { Inject } from '@nestjs/common';
import { type RequestContext, primaryRole } from '../../../common/auth/request-context';
import { conflict, consentRequired, notFound, validationFailed } from '../../../common/errors';
import { addToOutbox } from '../../../common/outbox/outbox';
import { SQL, type Sql, type Tx } from '../../../db/database';
import { withContext } from '../../../db/tenant';
import { AuditWriter } from '../../audit';
import { OBJECT_STORAGE_PORT, type ObjectStoragePort } from '../../integration-ports';
import { ConsentService } from '../../privacy';
import {
  CURRENT_STATUSES,
  CV_MAX_BYTES,
  CV_TYPES,
  CV_UPLOAD_TTL_SECONDS,
  type CvContentType,
  type CvStatus,
  canMove,
  derivedArtifactKeys,
  magicMatches,
  validateUploadRequest,
} from '../domain/cv';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface Row {
  id: string;
  object_key: string;
  content_type: CvContentType;
  declared_bytes: number;
  stored_bytes: number | null;
  status: CvStatus;
  status_reason: string | null;
  upload_expires_at: Date;
  created_at: Date;
  updated_at: Date;
}

const view = (r: Row) => ({
  id: r.id,
  contentType: r.content_type,
  format: CV_TYPES[r.content_type].ext,
  bytes: r.stored_bytes ?? r.declared_bytes,
  status: r.status,
  statusReason: r.status_reason,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

/**
 * CV upload to quarantine (T-04-08, C2.2, ADR-015). Needs the `cv_processing` consent at every step
 * (BR-05, C2.7). The file name is never stored. After the upload is verified the document waits for the
 * malware scan (`cv.uploaded` on the outbox; A01 scans and parses in increment 3).
 */
export class CvService {
  constructor(
    @Inject(SQL) private readonly sql: Sql,
    @Inject(AuditWriter) private readonly audit: AuditWriter,
    @Inject(ConsentService) private readonly consents: ConsentService,
    @Inject(OBJECT_STORAGE_PORT) private readonly storage: ObjectStoragePort,
  ) {}

  private run<T>(ctx: RequestContext, fn: (tx: Tx, userId: string) => Promise<T>): Promise<T> {
    if (!ctx.userId) throw notFound();
    return withContext(
      this.sql,
      { userId: ctx.userId, role: primaryRole(ctx), establishmentId: null },
      async (tx) => {
        await tx`INSERT INTO core.candidate_profiles (user_id) VALUES (${ctx.userId}) ON CONFLICT DO NOTHING`;
        return fn(tx, ctx.userId!);
      },
    );
  }

  private async requireConsent(tx: Tx, userId: string) {
    if (!(await this.consents.isGranted(tx, userId, 'cv_processing')))
      throw consentRequired('cv_processing');
  }

  private auditWrite(
    tx: Tx,
    ctx: RequestContext,
    id: string,
    action: string,
    payload: Record<string, unknown>,
  ) {
    return this.audit.write(tx, {
      actor: { id: ctx.userId, role: primaryRole(ctx) },
      action,
      entity: { type: 'cv_document', id },
      payload,
    });
  }

  async list(ctx: RequestContext) {
    return this.run(ctx, async (tx, userId) => {
      const rows = await tx<Row[]>`SELECT * FROM core.cv_documents
        WHERE user_id = ${userId} AND status <> 'deleted' ORDER BY created_at DESC LIMIT 20`;
      const current = rows.find((r) => CURRENT_STATUSES.includes(r.status));
      return { current: current ? view(current) : null, items: rows.map(view) };
    });
  }

  /** Step 1: a presigned upload into quarantine, constrained to the declared type and 5 MB. */
  async requestUpload(
    ctx: RequestContext,
    body: { fileName?: unknown; contentType?: unknown; size?: unknown },
  ) {
    const problems = validateUploadRequest(body);
    if (problems.length) throw validationFailed(problems.join('; '));
    return this.run(ctx, async (tx, userId) => {
      await this.requireConsent(tx, userId);
      const pending = await tx`SELECT 1 FROM core.cv_documents WHERE user_id = ${userId}
        AND status = 'awaiting_upload' AND upload_expires_at > now()`;
      if (pending.length >= 3) throw conflict('Too many uploads in progress');
      const [r] = await tx<Row[]>`INSERT INTO core.cv_documents
          (user_id, object_key, content_type, declared_bytes, upload_expires_at)
        VALUES (${userId}, 'pending', ${body.contentType as string}, ${body.size as number},
          now() + make_interval(secs => ${CV_UPLOAD_TTL_SECONDS}))
        RETURNING *`;
      const key = `quarantine/cv/${r!.id}`;
      await tx`UPDATE core.cv_documents SET object_key = ${key} WHERE id = ${r!.id}`;
      const upload = await this.storage.presignUpload(key, {
        contentType: body.contentType as string,
        maxBytes: Math.min(body.size as number, CV_MAX_BYTES),
        ttlSeconds: CV_UPLOAD_TTL_SECONDS,
      });
      await this.auditWrite(tx, ctx, r!.id, 'cv.upload_requested', {
        format: CV_TYPES[body.contentType as CvContentType].ext,
        bytes: body.size,
      });
      return { document: view({ ...r!, object_key: key }), upload };
    });
  }

  /**
   * Step 2, after the browser's PUT: verify the stored object (size, first bytes) and hand it to the scan.
   * A mismatch rejects the document and deletes the object; it is never opened beyond its first bytes.
   */
  async completeUpload(ctx: RequestContext, id: string) {
    if (!UUID.test(id)) throw notFound();
    return this.run(ctx, async (tx, userId) => {
      await this.requireConsent(tx, userId);
      const [r] = await tx<
        Row[]
      >`SELECT * FROM core.cv_documents WHERE id = ${id} AND user_id = ${userId} FOR UPDATE`;
      if (!r) throw notFound();
      if (r.status !== 'awaiting_upload') throw conflict(`Document is ${r.status}`);
      const meta = await this.storage.stat(r.object_key);
      if (!meta) {
        if (r.upload_expires_at > new Date()) throw conflict('The file has not arrived yet');
        return this.reject(tx, ctx, r, 'upload_expired');
      }
      const bytes = await this.storage.get(r.object_key);
      const head = bytes ? bytes.subarray(0, 8) : new Uint8Array();
      if (meta.size > CV_MAX_BYTES) return this.reject(tx, ctx, r, 'too_large');
      if (meta.contentType !== r.content_type || !magicMatches(r.content_type, head))
        return this.reject(tx, ctx, r, 'type_mismatch');
      // The newest verified CV replaces the previous one; the old object is removed (data minimization).
      // Locked first: CV processing writes derived text only under the same row lock and only while the
      // document still waits, so nothing can be stored for a document after it was replaced.
      const previous = await tx<Row[]>`SELECT * FROM core.cv_documents WHERE user_id = ${userId}
        AND id <> ${id} AND status = ANY(${CURRENT_STATUSES as unknown as string[]}) FOR UPDATE`;
      for (const p of previous) {
        await this.removeObjects(p.id, p.object_key);
        await tx`UPDATE core.cv_documents SET status = 'replaced' WHERE id = ${p.id}`;
        await this.auditWrite(tx, ctx, p.id, 'cv.replaced', { by: id });
        // Open processing jobs for it are cancelled by the worker.
        await addToOutbox(tx, { topic: 'cv.replaced', payload: { documentId: p.id, userId } });
      }
      const [u] = await tx<
        Row[]
      >`UPDATE core.cv_documents SET status = 'scan_pending', stored_bytes = ${meta.size},
          uploaded_at = now()
        WHERE id = ${id} RETURNING *`;
      await this.auditWrite(tx, ctx, id, 'cv.uploaded', {
        bytes: meta.size,
        format: CV_TYPES[r.content_type].ext,
      });
      // A01 picks this up: scan first, parse only if clean (consent is checked again by the job).
      await addToOutbox(tx, { topic: 'cv.uploaded', payload: { documentId: id, userId } });
      return view(u!);
    });
  }

  private async reject(tx: Tx, ctx: RequestContext, r: Row, reason: string) {
    await this.storage.delete(r.object_key);
    const [u] = await tx<
      Row[]
    >`UPDATE core.cv_documents SET status = 'rejected', status_reason = ${reason}
      WHERE id = ${r.id} RETURNING *`;
    await this.auditWrite(tx, ctx, r.id, 'cv.rejected', { reason });
    return view(u!);
  }

  /** The file and everything derived from it (extracted and masked text, T-06-02). */
  private async removeObjects(id: string, objectKey: string) {
    for (const k of [objectKey, ...derivedArtifactKeys(id)]) await this.storage.delete(k);
  }

  /** SK-04 delete: the object goes at once; the record stays as `deleted` for the audit trail. */
  async remove(ctx: RequestContext, id: string) {
    if (!UUID.test(id)) throw notFound();
    return this.run(ctx, async (tx, userId) => {
      const [r] = await tx<
        Row[]
      >`SELECT * FROM core.cv_documents WHERE id = ${id} AND user_id = ${userId} FOR UPDATE`;
      if (!r || r.status === 'deleted') throw notFound();
      if (!canMove(r.status, 'deleted')) throw conflict(`Document is ${r.status}`);
      await this.removeObjects(r.id, r.object_key);
      await tx`UPDATE core.cv_documents SET status = 'deleted' WHERE id = ${id}`;
      await this.auditWrite(tx, ctx, id, 'cv.deleted', { from: r.status });
      await addToOutbox(tx, { topic: 'cv.deleted', payload: { documentId: id, userId } });
      return { deleted: true };
    });
  }
}
