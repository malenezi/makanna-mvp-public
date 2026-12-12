/**
 * CV document (T-04-08, C2.2, ADR-015). PDF or DOCX up to 5 MB (RFP), uploaded straight to quarantine.
 * The type is checked three times: declared at request, signed into the upload URL, and read from the
 * file's first bytes before the document leaves `awaiting_upload`.
 */
export const CV_TYPES = {
  'application/pdf': { ext: 'pdf', magic: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document': {
    ext: 'docx',
    magic: [0x50, 0x4b, 0x03, 0x04], // ZIP container
  },
} as const;
export type CvContentType = keyof typeof CV_TYPES;
export const CV_MAX_BYTES = 5 * 1024 * 1024;
export const CV_UPLOAD_TTL_SECONDS = 15 * 60;

export const CV_STATUSES = [
  'awaiting_upload',
  'scan_pending',
  'rejected',
  'clean',
  'infected',
  'parsing',
  'parsed',
  'unreadable',
  'replaced',
  'deleted',
  'erasure_pending',
  'erased',
  'retained',
] as const;
export type CvStatus = (typeof CV_STATUSES)[number];

/**
 * Same pairs as the trigger (migrations 0011 and 0014). Scan and parsing steps are driven by A01
 * (increment 3). Erasure after a `cv_processing` withdrawal starts in the database (0014) and ends in
 * `CvErasureService`.
 */
export const CV_TRANSITIONS: Readonly<Record<CvStatus, readonly CvStatus[]>> = {
  awaiting_upload: ['scan_pending', 'rejected', 'deleted', 'erasure_pending'],
  scan_pending: ['clean', 'infected', 'deleted', 'replaced', 'erasure_pending'],
  clean: ['parsing', 'deleted', 'replaced', 'erasure_pending'],
  parsing: ['parsed', 'unreadable', 'deleted', 'replaced', 'erasure_pending'],
  parsed: ['deleted', 'replaced', 'erasure_pending'],
  rejected: ['deleted', 'erasure_pending'],
  infected: ['deleted', 'erasure_pending'],
  unreadable: ['deleted', 'erasure_pending'],
  replaced: ['deleted'],
  deleted: [],
  erasure_pending: ['erased', 'retained'],
  erased: [],
  retained: [],
};

/** Storage keys where processing stages keep a document's derived artifacts (A01/A02 write here). */
export function derivedArtifactKeys(documentId: string): string[] {
  return ['text', 'text-offsets', 'masked', 'masking-report', 'skill-suggestions'].map(
    (n) => `derived/cv/${documentId}/${n}`,
  );
}

export const canMove = (from: CvStatus, to: CvStatus) => CV_TRANSITIONS[from].includes(to);

/** A document that counts as the seeker's current CV (SK-04 card). */
export const CURRENT_STATUSES: readonly CvStatus[] = ['scan_pending', 'clean', 'parsing', 'parsed'];

export function validateUploadRequest(
  b: { fileName?: unknown; contentType?: unknown; size?: unknown } | null,
): string[] {
  if (!b || typeof b !== 'object') return ['body must be an object'];
  const out: string[] = [];
  const type = b.contentType;
  if (typeof type !== 'string' || !(type in CV_TYPES)) out.push('contentType must be PDF or DOCX');
  if (!Number.isInteger(b.size) || (b.size as number) <= 0) out.push('size is invalid');
  else if ((b.size as number) > CV_MAX_BYTES) out.push('file is larger than 5 MB');
  if (typeof b.fileName !== 'string' || b.fileName.length === 0 || b.fileName.length > 255)
    out.push('fileName is invalid');
  else if (typeof type === 'string' && type in CV_TYPES) {
    const ext = b.fileName.toLowerCase().split('.').pop();
    if (ext !== CV_TYPES[type as CvContentType].ext)
      out.push('file extension does not match the type');
  }
  return out;
}

/** True when the file's first bytes match its declared type. */
export function magicMatches(type: CvContentType, head: Uint8Array): boolean {
  const m = CV_TYPES[type].magic;
  return head.length >= m.length && m.every((b, i) => head[i] === b);
}
