/**
 * Arabic search normalization (T-02-04 Combobox): folds the spellings people type interchangeably,
 * so «إدارة», «اداره» and «إدارةُ» all match. Used for matching only, never for display.
 */
const DIACRITICS = /[ؐ-ًؚ-ٰٟۖ-ۭ]/g;
const TATWEEL = /ـ/g;

export function normalizeArabic(input: string): string {
  return input
    .normalize('NFC')
    .replace(DIACRITICS, '')
    .replace(TATWEEL, '')
    .replace(/[إأآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesQuery(label: string, query: string): boolean {
  const q = normalizeArabic(query);
  return q === '' || normalizeArabic(label).includes(q);
}
