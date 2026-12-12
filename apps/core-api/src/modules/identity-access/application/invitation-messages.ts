import type { Role } from '../../../common/auth/request-context';

const ROLE_AR: Record<Role, string> = {
  seeker: 'باحث عن عمل',
  employer_delegate: 'مفوض المنشأة',
  employer_hr: 'مسؤول الموارد البشرية',
  reviewer: 'مراجع',
  platform_admin: 'مشرف المنصة',
};
const ROLE_EN: Record<Role, string> = {
  seeker: 'job seeker',
  employer_delegate: 'establishment delegate',
  employer_hr: 'HR officer',
  reviewer: 'reviewer',
  platform_admin: 'platform administrator',
};

/** Gregorian date, Riyadh time, Latin digits (OD-20 default). */
const dateAr = (d: Date) =>
  new Intl.DateTimeFormat('ar-SA-u-ca-gregory-nu-latn', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d);
const dateEn = (d: Date) =>
  new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Riyadh',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  }).format(d);

/** SMS: Arabic, short, the link last so it is not broken by right-to-left rendering. */
export function invitationSms(link: string, expiresAt: Date): string {
  return `مكنا: وصلتك دعوة للانضمام. افتح الرابط قبل ${dateAr(expiresAt)}:\n${link}`;
}

/** Email: Arabic first, then English. No personal data beyond the role. */
export function invitationEmail(
  link: string,
  role: Role,
  expiresAt: Date,
): { subject: string; text: string } {
  return {
    subject: 'دعوة للانضمام إلى مكنا · Invitation to join MAKANNA',
    text: [
      `وصلتك دعوة للانضمام إلى مكنا بدور «${ROLE_AR[role]}».`,
      `افتح الرابط قبل ${dateAr(expiresAt)}، ثم سجّل الدخول بهذا البريد:`,
      link,
      'مكنا منصة سعودية خاصة، ولا تمثّل جهة حكومية.',
      '',
      `You have been invited to join MAKANNA as ${ROLE_EN[role]}.`,
      `Open the link before ${dateEn(expiresAt)} and sign in with this email address:`,
      link,
      'MAKANNA is a private Saudi platform, not a government entity.',
    ].join('\n'),
  };
}
