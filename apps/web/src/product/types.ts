/** Shapes the increment 2 screens read from the core API (see packages/contracts/openapi/core.yaml). */
export interface Named {
  code: string;
  nameAr: string | null;
  nameEn: string | null;
}

export interface EstablishmentView {
  id: string;
  status: 'draft' | 'pending' | 'active' | 'rejected' | 'suspended';
  statusReason: string | null;
  nameAr: string;
  nameEn: string | null;
  crNumber: string | null;
  economicActivityCode: string | null;
  sizeBand: string | null;
  city: string | null;
  contactName: string | null;
  contactEmail: string | null;
  submittedAt: string | null;
  activatedAt: string | null;
}

export interface VacancySettings {
  contractTypes: string[];
  qualificationLevels: string[];
  languageLevels: string[];
  descriptionMinLength: number;
  levelBands: Array<{ code: string; minYears: number }>;
}

export interface VacancyListItem {
  id: string;
  title: string;
  status: 'draft' | 'published' | 'paused' | 'closed';
  occupation: Partial<Named> | null;
  confirmed: boolean;
  readyForMatching: boolean;
  updatedAt: string;
}

export interface VacancySkill extends Named {
  importance: 'required' | 'preferred';
  source: 'extracted' | 'added';
  evidence: string | null;
}

export interface VacancyFile {
  id: string;
  status: VacancyListItem['status'];
  title: string;
  description: string;
  city: string | null;
  contractType: string | null;
  experienceMin: number | null;
  experienceMax: number | null;
  qualificationLevel: string | null;
  qualificationField: string | null;
  languages: Array<{ code: string; level: string }>;
  closeReason: string | null;
  confirmedAt: string | null;
  publishedAt: string | null;
  version: number;
  updatedAt: string;
  classification: {
    occupation: Named | null;
    jobFamily: Named | null;
    level: string | null;
    taxonomyVersion: string | null;
    localization: {
      ratioPercent: number | null;
      establishmentThreshold: number | null;
      effectiveDate: string;
      source: string;
      sourceUpdated: string | null;
      guidanceOnly: true;
    } | null;
  };
  skills: VacancySkill[];
  readiness: {
    readyForMatching: boolean;
    establishmentStatus: string | null;
    fieldsMissing: string[];
    gaps: string[];
  };
  history: Array<{
    fromStatus: string | null;
    toStatus: string;
    reason: string | null;
    actorRole: string;
    occurredAt: string;
  }>;
}

export interface ReferenceItem extends Named {
  familyCode?: string | null;
}

export interface ConsentPurpose {
  purpose: string;
  current: {
    version: number;
    provisional: boolean;
    title: { ar: string; en: string };
    allows: { ar: string; en: string };
    without: { ar: string; en: string };
    body: { ar: string; en: string };
  };
  state: 'none' | 'granted' | 'declined' | 'withdrawn';
  stateVersion: number | null;
  stateAt: string | null;
  withdrawalEffectiveBy: string | null;
  newerTextAvailable: boolean;
}

export interface Consents {
  purposes: ConsentPurpose[];
  firstRunComplete: boolean;
}

export interface ConsentHistory {
  items: Array<{
    purpose: string;
    version: number;
    action: 'granted' | 'declined' | 'withdrawn';
    occurredAt: string;
    effectiveBy: string | null;
  }>;
}

export interface Profile {
  fullName: string | null;
  email: string | null;
  city: string | null;
  preferredCities: string[];
  preferredContractTypes: string[];
  languages: Array<{ code: string; level: string }>;
  experiences: Array<{
    id: string;
    title: string;
    employerName: string | null;
    start: string;
    end: string | null;
    current: boolean;
    description: string | null;
  }>;
  qualifications: Array<{
    id: string;
    level: string;
    field: string | null;
    institution: string | null;
    year: number | null;
  }>;
  skills: Array<Named & { source: string; evidence: string | null; confidence: number | null }>;
  skillsConfirmedAt: string | null;
  readiness: { matchEligible: boolean; gaps: string[] };
}

export interface ProfileSettings {
  contractTypes: string[];
  qualificationLevels: string[];
  languageLevels: string[];
}

export interface CvDocument {
  id: string;
  status: string;
  format: 'pdf' | 'docx' | null;
  bytes: number | null;
  statusReason: string | null;
  createdAt: string;
}

export interface CvList {
  current: CvDocument | null;
  items: CvDocument[];
}

/** The reference name in the page language, falling back to the other one and then the code. */
export const nameOf = (n: Partial<Named> | null | undefined, locale: string): string =>
  (locale === 'ar' ? (n?.nameAr ?? n?.nameEn) : (n?.nameEn ?? n?.nameAr)) ?? n?.code ?? '';
