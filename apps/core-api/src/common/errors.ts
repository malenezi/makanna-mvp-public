import { HttpException, HttpStatus } from '@nestjs/common';

/**
 * Stable error codes (RFC 9457 `code`). Catalogue: packages/contracts/errors/catalogue.json.
 * Records a caller may not know exist are reported as NOT_FOUND, never FORBIDDEN (CLAUDE.md §9).
 */
export type ErrorCode =
  | 'AUTH_REQUIRED'
  | 'FORBIDDEN'
  | 'NOT_FOUND'
  | 'VALIDATION_FAILED'
  | 'CONFLICT'
  | 'INVITATION_EXPIRED'
  | 'INVITATION_USED'
  | 'INVITATION_REVOKED'
  | 'IDEMPOTENCY_KEY_REUSED'
  | 'IDEMPOTENCY_IN_PROGRESS'
  | 'RATE_LIMITED'
  | 'INTEGRATION_NOT_CONNECTED'
  | 'CONSENT_REQUIRED'
  | 'PROCESSING_NOT_ALLOWED'
  | 'SUGGESTION_OUTDATED'
  | 'EXTRACTION_NOT_ALLOWED'
  | 'EMBEDDING_NOT_ALLOWED'
  | 'MATCHING_NOT_ALLOWED'
  | 'INTERNAL';

export class AppError extends HttpException {
  constructor(
    readonly code: ErrorCode,
    status: HttpStatus,
    title: string,
  ) {
    super(title, status);
  }
}

export const authRequired = () =>
  new AppError('AUTH_REQUIRED', HttpStatus.UNAUTHORIZED, 'Authentication required');
export const forbidden = () => new AppError('FORBIDDEN', HttpStatus.FORBIDDEN, 'Not permitted');
export const notFound = () => new AppError('NOT_FOUND', HttpStatus.NOT_FOUND, 'Not found');
export const validationFailed = (title = 'Invalid request') =>
  new AppError('VALIDATION_FAILED', HttpStatus.BAD_REQUEST, title);
export const conflict = (title = 'Not allowed in the current state') =>
  new AppError('CONFLICT', HttpStatus.CONFLICT, title);
export const consentRequired = (purpose: string) =>
  new AppError('CONSENT_REQUIRED', HttpStatus.FORBIDDEN, `Consent required: ${purpose}`);
