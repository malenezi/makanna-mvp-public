'use server';
import { redirect } from 'next/navigation';
import { coreApi } from '../../../../product/core-api';
import { optInt, optStr, outcomeUrl, str } from '../../../../product/forms';
import type { EstablishmentView, VacancyFile } from '../../../../product/types';

/**
 * Employer commands (J-EM-1 step 3, J-EM-2). Each one calls the core API, which decides access and
 * validity, then returns to the page with the outcome in the query string.
 */
const UUID = /^[0-9a-f-]{36}$/i;
const LOCALE = /^(ar|en)$/;

function base(f: FormData) {
  const locale = LOCALE.test(str(f, 'locale')) ? str(f, 'locale') : 'ar';
  const id = str(f, 'id');
  return { locale, id: UUID.test(id) ? id : '', idem: str(f, '_idem') || undefined };
}

// ---------- establishment (EM-01) ----------

export async function saveEstablishment(f: FormData): Promise<void> {
  const { locale, id } = base(f);
  const page = `/${locale}/employer/establishment`;
  const body: Partial<EstablishmentView> = {
    nameAr: str(f, 'nameAr'),
    nameEn: optStr(f, 'nameEn'),
    crNumber: optStr(f, 'crNumber'),
    economicActivityCode: optStr(f, 'economicActivityCode'),
    sizeBand: optStr(f, 'sizeBand'),
    city: optStr(f, 'city'),
    contactName: optStr(f, 'contactName'),
    contactEmail: optStr(f, 'contactEmail'),
  };
  const r = await coreApi(`/establishments/${id}`, { method: 'PATCH', body });
  redirect(outcomeUrl(page, r, 'saved'));
}

export async function submitEstablishment(f: FormData): Promise<void> {
  const { locale, id, idem } = base(f);
  const r = await coreApi(`/establishments/${id}/submit`, { method: 'POST', idempotencyKey: idem });
  redirect(outcomeUrl(`/${locale}/employer/establishment`, r, 'submitted'));
}

// ---------- vacancies (EM-04 … EM-07) ----------

export async function createVacancy(f: FormData): Promise<void> {
  const { locale, idem } = base(f);
  const r = await coreApi<{ id: string }>('/vacancies', {
    method: 'POST',
    body: { title: str(f, 'title') },
    idempotencyKey: idem,
  });
  if (r.ok) redirect(`/${locale}/employer/vacancies/${r.data.id}?ok=created`);
  redirect(outcomeUrl(`/${locale}/employer/vacancies`, r, 'created'));
}

const filePage = (locale: string, id: string) => `/${locale}/employer/vacancies/${id}`;

export async function saveVacancyDetails(f: FormData): Promise<void> {
  const { locale, id } = base(f);
  const languages = ['ar', 'en']
    .map((code) => ({ code, level: str(f, `lang_${code}`) }))
    .filter((l) => l.level);
  const r = await coreApi(`/vacancies/${id}`, {
    method: 'PATCH',
    body: {
      title: str(f, 'title'),
      description: str(f, 'description'),
      city: optStr(f, 'city'),
      contractType: optStr(f, 'contractType'),
      experienceMin: optInt(f, 'experienceMin'),
      experienceMax: optInt(f, 'experienceMax'),
      qualificationLevel: optStr(f, 'qualificationLevel'),
      qualificationField: optStr(f, 'qualificationField'),
      languages,
    },
  });
  redirect(outcomeUrl(filePage(locale, id), r, 'saved', 'details'));
}

export async function chooseOccupation(f: FormData): Promise<void> {
  const { locale, id } = base(f);
  const r = await coreApi(`/vacancies/${id}/classification`, {
    method: 'PUT',
    body: { occupationCode: str(f, 'code') },
  });
  redirect(outcomeUrl(filePage(locale, id), r, 'classified', 'classification'));
}

/** Skills change as a whole list: read the file, apply the one change, write the list back. */
async function changeSkills(
  f: FormData,
  change: (skills: VacancyFile['skills']) => VacancyFile['skills'],
): Promise<void> {
  const { locale, id } = base(f);
  const current = await coreApi<VacancyFile>(`/vacancies/${id}`);
  if (!current.ok) redirect(outcomeUrl(filePage(locale, id), current, 'skills', 'skills'));
  const next = change(current.data.skills).map((s) => ({
    code: s.code,
    importance: s.importance,
    source: s.source,
    evidence: s.evidence ?? null,
  }));
  const r = await coreApi(`/vacancies/${id}/skills`, { method: 'PUT', body: { skills: next } });
  redirect(outcomeUrl(filePage(locale, id), r, 'skills', 'skills'));
}

export async function addVacancySkill(f: FormData): Promise<void> {
  const code = str(f, 'code');
  const importance = str(f, 'importance') === 'preferred' ? 'preferred' : 'required';
  await changeSkills(f, (skills) =>
    skills.some((s) => s.code === code)
      ? skills
      : [
          ...skills,
          { code, importance, source: 'added', evidence: null, nameAr: null, nameEn: null },
        ],
  );
}

export async function removeVacancySkill(f: FormData): Promise<void> {
  const code = str(f, 'code');
  await changeSkills(f, (skills) => skills.filter((s) => s.code !== code));
}

export async function toggleVacancySkill(f: FormData): Promise<void> {
  const code = str(f, 'code');
  await changeSkills(f, (skills) =>
    skills.map((s) =>
      s.code === code
        ? { ...s, importance: s.importance === 'required' ? 'preferred' : 'required' }
        : s,
    ),
  );
}

export async function confirmVacancy(f: FormData): Promise<void> {
  const { locale, id, idem } = base(f);
  const r = await coreApi(`/vacancies/${id}/confirm`, { method: 'POST', idempotencyKey: idem });
  redirect(outcomeUrl(filePage(locale, id), r, 'confirmed', 'confirm'));
}

const ACTIONS = {
  publish: 'published',
  pause: 'paused',
  resume: 'resumed',
  close: 'closed',
} as const;

export async function transitionVacancy(f: FormData): Promise<void> {
  const { locale, id, idem } = base(f);
  const action = str(f, 'action') as keyof typeof ACTIONS;
  if (!(action in ACTIONS)) redirect(filePage(locale, id));
  const r = await coreApi(`/vacancies/${id}/${action}`, {
    method: 'POST',
    idempotencyKey: idem,
    ...(action === 'close' ? { body: { reason: str(f, 'reason') } } : {}),
  });
  // The only free-text input of a transition is the closing reason.
  const out = !r.ok && r.code === 'VALIDATION_FAILED' ? { ...r, fields: ['reason'] } : r;
  redirect(outcomeUrl(filePage(locale, id), out, ACTIONS[action], 'confirm'));
}
