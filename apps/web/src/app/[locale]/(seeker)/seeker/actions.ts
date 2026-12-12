'use server';
import { redirect } from 'next/navigation';
import { coreApi } from '../../../../product/core-api';
import { list, optInt, optStr, outcomeUrl, str } from '../../../../product/forms';
import type { Profile } from '../../../../product/types';

/**
 * Seeker commands (J-SK-1 steps 4–8, J-SK-4 steps 1–2). The core API records consent with the text
 * version shown, enforces the consent guard on CV uploads and keeps every change audited.
 */
const LOCALE = /^(ar|en)$/;
const PURPOSE = /^[a-z_]{2,40}$/;
const ID = /^[0-9a-f-]{36}$/i;
const ctx = (f: FormData) => ({
  locale: LOCALE.test(str(f, 'locale')) ? str(f, 'locale') : 'ar',
  idem: str(f, '_idem') || undefined,
});

// ---------- consents (SK-01, SK-12) ----------

/** First run: one decision per purpose, each with the version the person read. */
export async function saveFirstRunConsents(f: FormData): Promise<void> {
  const { locale, idem } = ctx(f);
  const decisions = list(f, 'purpose')
    .filter((p) => PURPOSE.test(p) && str(f, `decision_${p}`))
    .map((p) => ({
      purpose: p,
      version: optInt(f, `version_${p}`),
      granted: str(f, `decision_${p}`) === 'grant',
    }));
  const r = await coreApi('/me/consents', {
    method: 'POST',
    idempotencyKey: idem,
    body: { decisions },
  });
  redirect(outcomeUrl(`/${locale}/seeker/privacy`, r, 'consents'));
}

export async function decideConsent(f: FormData): Promise<void> {
  const { locale, idem } = ctx(f);
  const purpose = str(f, 'purpose');
  const granted = str(f, 'decision') === 'grant';
  const r = await coreApi('/me/consents', {
    method: 'POST',
    idempotencyKey: idem,
    body: { decisions: [{ purpose, version: optInt(f, 'version'), granted }] },
  });
  redirect(
    outcomeUrl(`/${locale}/seeker/privacy`, r, granted ? 'granted' : 'declined', `p-${purpose}`),
  );
}

export async function withdrawConsent(f: FormData): Promise<void> {
  const { locale, idem } = ctx(f);
  const purpose = str(f, 'purpose');
  if (!PURPOSE.test(purpose)) redirect(`/${locale}/seeker/privacy`);
  const r = await coreApi(`/me/consents/${purpose}/withdraw`, {
    method: 'POST',
    idempotencyKey: idem,
  });
  redirect(outcomeUrl(`/${locale}/seeker/privacy`, r, 'withdrawn', `p-${purpose}`));
}

// ---------- profile (SK-03) ----------

const profilePage = (locale: string) => `/${locale}/seeker/profile`;

export async function saveProfile(f: FormData): Promise<void> {
  const { locale } = ctx(f);
  const cities = str(f, 'preferredCities')
    .split(/[,،]/)
    .map((c) => c.trim())
    .filter(Boolean);
  const languages = ['ar', 'en']
    .map((code) => ({ code, level: str(f, `lang_${code}`) }))
    .filter((l) => l.level);
  const r = await coreApi('/me/profile', {
    method: 'PATCH',
    body: {
      fullName: optStr(f, 'fullName'),
      email: optStr(f, 'email'),
      city: optStr(f, 'city'),
      preferredCities: cities,
      preferredContractTypes: list(f, 'preferredContractTypes'),
      languages,
    },
  });
  redirect(outcomeUrl(profilePage(locale), r, 'saved', 'basics'));
}

export async function addExperience(f: FormData): Promise<void> {
  const { locale, idem } = ctx(f);
  const current = f.get('current') === 'on';
  const r = await coreApi('/me/profile/experiences', {
    method: 'POST',
    idempotencyKey: idem,
    body: {
      title: str(f, 'title'),
      employerName: optStr(f, 'employerName'),
      start: str(f, 'start'),
      end: current ? null : optStr(f, 'end'),
      current,
      description: optStr(f, 'description'),
    },
  });
  redirect(outcomeUrl(profilePage(locale), r, 'experienceAdded', 'experiences'));
}

export async function removeExperience(f: FormData): Promise<void> {
  const { locale } = ctx(f);
  const id = str(f, 'id');
  const r = ID.test(id)
    ? await coreApi(`/me/profile/experiences/${id}`, { method: 'DELETE' })
    : { ok: false as const, code: 'NOT_FOUND', fields: [] as string[] };
  redirect(outcomeUrl(profilePage(locale), r, 'removed', 'experiences'));
}

export async function addQualification(f: FormData): Promise<void> {
  const { locale, idem } = ctx(f);
  const r = await coreApi('/me/profile/qualifications', {
    method: 'POST',
    idempotencyKey: idem,
    body: {
      level: str(f, 'level'),
      field: optStr(f, 'field'),
      institution: optStr(f, 'institution'),
      year: optInt(f, 'year'),
    },
  });
  redirect(outcomeUrl(profilePage(locale), r, 'qualificationAdded', 'qualifications'));
}

export async function removeQualification(f: FormData): Promise<void> {
  const { locale } = ctx(f);
  const id = str(f, 'id');
  const r = ID.test(id)
    ? await coreApi(`/me/profile/qualifications/${id}`, { method: 'DELETE' })
    : { ok: false as const, code: 'NOT_FOUND', fields: [] as string[] };
  redirect(outcomeUrl(profilePage(locale), r, 'removed', 'qualifications'));
}

// ---------- skills (SK-05) ----------

async function changeSkills(f: FormData, change: (codes: string[]) => string[]): Promise<void> {
  const { locale } = ctx(f);
  const current = await coreApi<Profile>('/me/profile');
  if (!current.ok) redirect(outcomeUrl(profilePage(locale), current, 'skills', 'skills'));
  const r = await coreApi('/me/skills', {
    method: 'PUT',
    body: { skills: change(current.data.skills.map((s) => s.code)) },
  });
  redirect(outcomeUrl(profilePage(locale), r, 'skills', 'skills'));
}

export async function addSkill(f: FormData): Promise<void> {
  const code = str(f, 'code');
  await changeSkills(f, (codes) => (codes.includes(code) ? codes : [...codes, code]));
}

export async function removeSkill(f: FormData): Promise<void> {
  const code = str(f, 'code');
  await changeSkills(f, (codes) => codes.filter((c) => c !== code));
}

export async function confirmSkills(f: FormData): Promise<void> {
  const { locale, idem } = ctx(f);
  const r = await coreApi('/me/skills/confirm', { method: 'POST', idempotencyKey: idem });
  redirect(outcomeUrl(profilePage(locale), r, 'skillsConfirmed', 'skills'));
}

// ---------- CV (SK-04) ----------

const TYPES: Record<string, string> = {
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
};
const MAX_BYTES = 5 * 1024 * 1024;

/**
 * The browser sends the file to this app only; the app asks the core API for a signed one-time URL
 * into quarantine, puts the bytes there and completes the upload. The file name is not stored.
 */
export async function uploadCv(f: FormData): Promise<void> {
  const { locale, idem } = ctx(f);
  const back = (code: string) =>
    redirect(outcomeUrl(profilePage(locale), { ok: false, code, fields: ['cv'] }, '', 'cv'));
  const file = f.get('cv');
  if (!(file instanceof File) || file.size === 0) return back('FILE_TYPE');
  if (file.size > MAX_BYTES) return back('TOO_LARGE');
  const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
  const contentType = TYPES[ext];
  if (!contentType) return back('FILE_TYPE');
  const ask = await coreApi<{
    document: { id: string };
    upload: { url: string; method: 'PUT'; headers: Record<string, string> };
  }>('/me/cv/uploads', {
    method: 'POST',
    idempotencyKey: idem,
    body: { fileName: `cv.${ext}`, contentType, size: file.size },
  });
  if (!ask.ok) redirect(outcomeUrl(profilePage(locale), ask, '', 'cv'));
  const put = await fetch(ask.data.upload.url, {
    method: 'PUT',
    headers: ask.data.upload.headers,
    body: Buffer.from(await file.arrayBuffer()),
  }).catch(() => null);
  if (!put || !put.ok) return back(put?.status === 413 ? 'TOO_LARGE' : 'UNAVAILABLE');
  const done = await coreApi<{ status: string }>(`/me/cv/${ask.data.document.id}/complete`, {
    method: 'POST',
  });
  if (done.ok && done.data.status === 'rejected') return back('FILE_REJECTED');
  redirect(outcomeUrl(profilePage(locale), done, 'cvUploaded', 'cv'));
}

export async function deleteCv(f: FormData): Promise<void> {
  const { locale } = ctx(f);
  const id = str(f, 'id');
  const r = ID.test(id)
    ? await coreApi(`/me/cv/${id}`, { method: 'DELETE' })
    : { ok: false as const, code: 'NOT_FOUND', fields: [] as string[] };
  redirect(outcomeUrl(profilePage(locale), r, 'cvDeleted', 'cv'));
}
