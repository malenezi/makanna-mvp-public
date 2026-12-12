import { describe, expect, it } from 'vitest';
import {
  CV_STATUSES,
  CV_TRANSITIONS,
  canMove,
  magicMatches,
  validateUploadRequest,
} from '../src/modules/candidates/domain/cv';

const PDF = 'application/pdf';
const DOCX = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

describe('CV document lifecycle (T-04-08)', () => {
  it('covers every status, and deleted is final', () => {
    expect(Object.keys(CV_TRANSITIONS).sort()).toEqual([...CV_STATUSES].sort());
    expect(CV_TRANSITIONS.deleted).toEqual([]);
  });

  it('never parses before the scan and never revives a rejected or infected file', () => {
    expect(canMove('scan_pending', 'parsing')).toBe(false);
    expect(canMove('awaiting_upload', 'clean')).toBe(false);
    expect(canMove('infected', 'clean')).toBe(false);
    expect(canMove('rejected', 'scan_pending')).toBe(false);
    expect(canMove('clean', 'parsing')).toBe(true);
    const erasure = ['deleted', 'erasure_pending', 'erased', 'retained'];
    for (const s of CV_STATUSES) if (!erasure.includes(s)) expect(canMove(s, 'deleted')).toBe(true);
    // Once erasure starts, the seeker cannot reach the document any more; only erasure can finish it.
    expect(CV_TRANSITIONS.erasure_pending).toEqual(['erased', 'retained']);
    expect(CV_TRANSITIONS.erased).toEqual([]);
    expect(CV_TRANSITIONS.retained).toEqual([]);
    for (const s of ['replaced', 'deleted'] as const)
      expect(canMove(s, 'erasure_pending')).toBe(false);
  });
});

describe('upload request and file check (C2.2)', () => {
  it('accepts PDF and DOCX up to 5 MB with a matching extension', () => {
    expect(validateUploadRequest({ fileName: 'cv.pdf', contentType: PDF, size: 1000 })).toEqual([]);
    expect(
      validateUploadRequest({ fileName: 'CV.DOCX', contentType: DOCX, size: 5 * 1024 * 1024 }),
    ).toEqual([]);
  });

  it('refuses other types, oversize files and mismatched extensions', () => {
    expect(
      validateUploadRequest({ fileName: 'cv.png', contentType: 'image/png', size: 10 }),
    ).toEqual(['contentType must be PDF or DOCX']);
    expect(
      validateUploadRequest({ fileName: 'cv.pdf', contentType: PDF, size: 5 * 1024 * 1024 + 1 }),
    ).toEqual(['file is larger than 5 MB']);
    expect(validateUploadRequest({ fileName: 'cv.docx', contentType: PDF, size: 10 })).toEqual([
      'file extension does not match the type',
    ]);
  });

  it('reads the type from the first bytes', () => {
    expect(magicMatches(PDF, new TextEncoder().encode('%PDF-1.7'))).toBe(true);
    expect(magicMatches(PDF, new TextEncoder().encode('MZ\x90\x00'))).toBe(false);
    expect(magicMatches(DOCX, new Uint8Array([0x50, 0x4b, 0x03, 0x04, 0x14]))).toBe(true);
    expect(magicMatches(DOCX, new Uint8Array([0x50]))).toBe(false);
  });
});
