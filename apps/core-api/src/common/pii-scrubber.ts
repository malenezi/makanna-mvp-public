/**
 * T-11-02: log PII scrubber. Applied to every log line (pino redact + this formatter).
 * Masks Saudi national/iqama IDs, phone numbers, emails and IBANs anywhere in strings.
 */
const PATTERNS: Array<[RegExp, string]> = [
  [/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[email]'],
  [/\bSA\d{2}[0-9A-Z]{20}\b/gi, '[iban]'],
  [/(?:\+?966|00966|0)?5\d{8}\b/g, '[phone]'],
  [/\b[12]\d{9}\b/g, '[national-id]'],
];

export const REDACT_PATHS = [
  'req.headers.authorization',
  'req.headers.cookie',
  // A service signature is replayable for five minutes (T-06-02 review): never written to a log.
  'req.headers["x-makanna-signature"]',
  // CV processing bodies (file, keyed identifier fingerprints), should any ever reach a log line.
  '*.fingerprints',
  '*.content',
  '*.password',
  '*.otp',
  '*.nationalId',
  '*.phone',
  '*.email',
  '*.cvText',
];

export function scrubString(input: string): string {
  return PATTERNS.reduce((s, [re, mask]) => s.replace(re, mask), input);
}

export function scrub<T>(value: T, depth = 0): T {
  if (depth > 8) return value;
  if (typeof value === 'string') return scrubString(value) as T;
  if (Array.isArray(value)) return value.map((v) => scrub(v, depth + 1)) as T;
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([k, v]) => [k, scrub(v, depth + 1)]),
    ) as T;
  }
  return value;
}
