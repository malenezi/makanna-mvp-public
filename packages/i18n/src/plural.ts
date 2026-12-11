/**
 * Arabic pluralization over the six CLDR categories (zero, one, two, few, many, other).
 * Adapted from the arabic-ui skill (JKc66/arabic-ui). Never concatenate count + noun by hand.
 */
export type GrammaticalCase = 'nominative' | 'oblique';

export interface ArabicPluralForms {
  zero: string;
  one: string;
  /** Dual: nominative (مرفوع بالألف) or oblique (منصوب/مجرور بالياء). */
  two: string | { nominative: string; oblique: string };
  /** 3–10: جمع قلة مجرور */
  few: string;
  /** 11–99: مفرد منصوب */
  many: string;
  /** 100+: مفرد مجرور */
  other: string;
}

export interface FormatArabicPluralOptions {
  digits?: 'latn' | 'arab';
  dualCase?: GrammaticalCase;
}

const rules = new Intl.PluralRules('ar');

export function formatArabicPlural(
  count: number,
  forms: ArabicPluralForms,
  options: FormatArabicPluralOptions = {},
): string {
  const category = rules.select(count) as keyof ArabicPluralForms;
  let template: string;
  if (category === 'two') {
    template =
      typeof forms.two === 'string' ? forms.two : forms.two[options.dualCase ?? 'nominative'];
  } else {
    template = forms[category] as string;
  }
  return template.replace('{n}', formatNumber(count, options.digits ?? 'latn'));
}

/** Latin digits by default (OD-20); Arabic-Indic on request. */
export function formatNumber(value: number, digits: 'latn' | 'arab' = 'latn'): string {
  return new Intl.NumberFormat(digits === 'arab' ? 'ar-SA-u-nu-arab' : 'ar-SA-u-nu-latn').format(
    value,
  );
}

export const NOUNS = {
  candidate: {
    zero: 'لا مرشحين',
    one: 'مرشح واحد',
    two: { nominative: 'مرشحان', oblique: 'مرشحَين' },
    few: '{n} مرشحين',
    many: '{n} مرشحًا',
    other: '{n} مرشح',
  },
  vacancy: {
    zero: 'لا وظائف',
    one: 'وظيفة واحدة',
    two: { nominative: 'وظيفتان', oblique: 'وظيفتين' },
    few: '{n} وظائف',
    many: '{n} وظيفةً',
    other: '{n} وظيفة',
  },
  workingDay: {
    zero: 'أقل من يوم عمل',
    one: 'يوم عمل واحد',
    two: { nominative: 'يوما عمل', oblique: 'يومَي عمل' },
    few: '{n} أيام عمل',
    many: '{n} يومَ عمل',
    other: '{n} يوم عمل',
  },
} satisfies Record<string, ArabicPluralForms>;
