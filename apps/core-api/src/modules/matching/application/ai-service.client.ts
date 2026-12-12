import { randomUUID } from 'node:crypto';
import { SIGNATURE_HEADER, signRequest } from '../../../common/security/service-signature';
import type { AiJobType } from '../domain/ai-job';

export interface AiServiceClientOptions {
  baseUrl: string;
  secret: string;
  fetchImpl?: typeof fetch;
  timeoutMs?: number;
}

/**
 * Signed requests from core-api to the AI service (T-05-01). The job id is the Idempotency-Key, so a
 * re-dispatch after a timeout never runs a job twice. The payload carries ids and versions, never CV text.
 */
export class AiServiceClient {
  constructor(private readonly o: AiServiceClientOptions) {}

  async submit(
    type: AiJobType,
    jobId: string,
    payload: Record<string, unknown>,
  ): Promise<{ status: number; body: unknown }> {
    const path = `/v1/jobs/${type}`;
    const body = JSON.stringify({ jobId, payload });
    const res = await (this.o.fetchImpl ?? fetch)(new URL(path, this.o.baseUrl), {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': jobId,
        'x-request-id': randomUUID(),
        [SIGNATURE_HEADER]: signRequest(this.o.secret, 'POST', path, body),
      },
      body,
      signal: AbortSignal.timeout(this.o.timeoutMs ?? 10_000),
    });
    const text = await res.text();
    let parsed: unknown = null;
    try {
      parsed = text ? JSON.parse(text) : null;
    } catch {
      parsed = null;
    }
    return { status: res.status, body: parsed };
  }
}
