export type Locale = 'ar' | 'en';
export const TIME_ZONE = 'Asia/Riyadh';

/** Gregorian by default; Hijri (Umm al-Qura) as an option (RFP N12, OD-17). Latin digits by default (OD-20). */
export function formatDate(
  date: Date,
  locale: Locale,
  opts: { calendar?: 'gregory' | 'islamic-umalqura'; digits?: 'latn' | 'arab' } = {},
): string {
  const calendar = opts.calendar ?? 'gregory';
  const digits = opts.digits ?? 'latn';
  const tag = locale === 'ar' ? `ar-SA-u-ca-${calendar}-nu-${digits}` : `en-GB-u-ca-${calendar}`;
  return new Intl.DateTimeFormat(tag, {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(date);
}

export function direction(locale: Locale): 'rtl' | 'ltr' {
  return locale === 'ar' ? 'rtl' : 'ltr';
}
