/** Direction A tokens (approved 2026-12-10, doc 10 v0.2 / doc 20 v0.2). Single source of truth. */
export const color = {
  navy: '#0B305E',
  blue900: '#043D78',
  azure500: '#0880C0',
  azure700: '#0A6FA8',
  teal400: '#14B1B9',
  teal700: '#0E7C83',
  canvas: '#F6F7F9',
  surface: '#FFFFFF',
  border: '#E1E6ED',
  text: '#1B2B3F',
  muted: '#475467',
  subtle: '#667085',
  success: '#1E7A46',
  successBg: '#ECF7F0',
  warning: '#8A4B00',
  warningBg: '#FFF4E5',
  danger: '#B42318',
  dangerBg: '#FEF0EF',
  info: '#0A6FA8',
  infoBg: '#EAF4FB',
} as const;

export const radius = { sm: '6px', md: '10px', lg: '16px' } as const;
export const font = {
  family: "'IBM Plex Sans Arabic', system-ui, sans-serif",
  lineHeight: { ar: 1.75, en: 1.55 },
} as const;
/** Gradient is reserved for the logo, the stage track and the landing accent band (doc 10 §1.1). */
export const brandGradient = `linear-gradient(90deg, ${color.blue900}, ${color.azure500}, ${color.teal400})`;

export type ColorToken = keyof typeof color;
