/** Badge tones for the statuses the increment 2 screens show. */
export const ESTABLISHMENT_TONE = {
  draft: 'neutral',
  pending: 'warning',
  active: 'success',
  rejected: 'danger',
  suspended: 'danger',
} as const;

export const VACANCY_TONE = {
  draft: 'neutral',
  published: 'success',
  paused: 'warning',
  closed: 'neutral',
} as const;

export const CONSENT_TONE = {
  none: 'neutral',
  granted: 'success',
  declined: 'neutral',
  withdrawn: 'warning',
} as const;

export const CV_TONE: Record<string, 'neutral' | 'info' | 'success' | 'warning' | 'danger'> = {
  awaiting_upload: 'neutral',
  scan_pending: 'info',
  rejected: 'danger',
  clean: 'success',
  infected: 'danger',
  parsing: 'info',
  parsed: 'success',
  unreadable: 'warning',
  replaced: 'neutral',
  deleted: 'neutral',
};
