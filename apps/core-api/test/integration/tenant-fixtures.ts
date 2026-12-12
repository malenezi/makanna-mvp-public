import type { Sql } from '../../src/db/database';

/**
 * Cross-tenant harness registry (T-03-09). Every tenant table needs an entry: how to insert one row for
 * an establishment (as owner, bypassing nothing but grants) and which column holds the tenant.
 * The harness fails when a table with row-level security has no entry here.
 */
export interface TenantFixture {
  tenantColumn: string;
  insert(owner: Sql, establishmentId: string): Promise<void>;
}

async function newVacancy(owner: Sql, establishmentId: string): Promise<string> {
  const [v] = await owner<
    { id: string }[]
  >`INSERT INTO core.vacancies (establishment_id, created_by, title)
    VALUES (${establishmentId}, gen_random_uuid(), 'وظيفة تجريبية') RETURNING id`;
  return v!.id;
}

export const TENANT_FIXTURES: Record<string, TenantFixture> = {
  'core.establishments': {
    tenantColumn: 'id',
    insert: async (owner, id) => {
      await owner`INSERT INTO core.establishments (id, name_ar, name_en, status, synthetic)
        VALUES (${id}, 'منشأة تجريبية', 'Synthetic establishment', 'active', true)
        ON CONFLICT (id) DO NOTHING`;
    },
  },
  'core.invitations': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      await owner`INSERT INTO core.invitations (establishment_id, role, source, invited_by, invited_by_role,
          channel, contact_hash, contact_hint, token_hash, expires_at)
        VALUES (${id}, 'employer_hr', 'establishment', gen_random_uuid(), 'employer_delegate', 'sms',
          'fixture', '+966 5•••••000', encode(gen_random_bytes(16), 'hex'), now() + interval '1 day')`;
    },
  },
  'core.role_bindings': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      await owner`INSERT INTO core.role_bindings (user_id, role, establishment_id)
        VALUES (gen_random_uuid(), 'employer_hr', ${id})`;
    },
  },
  'core.vacancies': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      await newVacancy(owner, id);
    },
  },
  'core.vacancy_classifications': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      const v = await newVacancy(owner, id);
      await owner`INSERT INTO core.vacancy_classifications (vacancy_id, establishment_id, occupation_code, taxonomy_version)
        VALUES (${v}, ${id}, 'acc.accountant', 'fixture')`;
    },
  },
  'core.vacancy_skills': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      const v = await newVacancy(owner, id);
      await owner`INSERT INTO core.vacancy_skills (vacancy_id, establishment_id, skill_code, importance, source)
        VALUES (${v}, ${id}, 'acc.gl', 'required', 'added')`;
    },
  },
  'core.vacancy_extractions': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      const v = await newVacancy(owner, id);
      await owner`INSERT INTO core.vacancy_extractions (vacancy_id, establishment_id, job_id, status,
          source_hash, vacancy_version, requested_by)
        VALUES (${v}, ${id}, gen_random_uuid(), 'requested', repeat('a', 64), 1, gen_random_uuid())`;
    },
  },
  'core.vacancy_embeddings': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      const v = await newVacancy(owner, id);
      await owner`INSERT INTO core.vacancy_embeddings (vacancy_id, establishment_id, model, model_version,
          provider, input_format, input_hash, embedding, job_id)
        VALUES (${v}, ${id}, 'fixture', 'v0', 'deterministic', 'embedding-input-v1', repeat('a', 64),
          ('[1' || repeat(',0', 1023) || ']')::vector, gen_random_uuid())`;
    },
  },
  'core.match_runs': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      const v = await newVacancy(owner, id);
      await owner`INSERT INTO core.match_runs (vacancy_id, establishment_id, vacancy_version, job_id,
          scoring_config_version)
        VALUES (${v}, ${id}, 1, gen_random_uuid(), 'scoring-v0-provisional')`;
    },
  },
  'core.match_results': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      const v = await newVacancy(owner, id);
      const [r] = await owner<{ id: string }[]>`INSERT INTO core.match_runs (vacancy_id,
          establishment_id, vacancy_version, job_id, scoring_config_version)
        VALUES (${v}, ${id}, 1, gen_random_uuid(), 'scoring-v0-provisional') RETURNING id`;
      await owner`INSERT INTO core.match_results (run_id, establishment_id, user_id, candidate_ref,
          similarity, filters)
        VALUES (${r!.id}, ${id}, gen_random_uuid(), 'fixture', 0.5, '{}')`;
    },
  },
  'core.vacancy_status_history': {
    tenantColumn: 'establishment_id',
    insert: async (owner, id) => {
      const v = await newVacancy(owner, id);
      await owner`INSERT INTO core.vacancy_status_history (vacancy_id, establishment_id, to_status, actor_role)
        VALUES (${v}, ${id}, 'draft', 'employer_hr')`;
    },
  },
};

/**
 * Tables in `core` that are deliberately not establishment-scoped, with the reason. `userScoped` tables
 * must still have forced row-level security (rows visible only to their user).
 */
export const NON_TENANT_TABLES: Record<string, { reason: string; userScoped: boolean }> = {
  'core.idempotency_keys': {
    reason: 'Idempotency-Key records belong to the requesting user, not to an establishment',
    userScoped: true,
  },
  'core.consent_purposes': {
    reason: 'Platform-wide list of consent purposes (configuration, no personal data)',
    userScoped: false,
  },
  'core.consent_purpose_versions': {
    reason: 'Platform-wide versioned consent texts (configuration, no personal data)',
    userScoped: false,
  },
  'core.consent_records': {
    reason: 'Consent belongs to the person, not to an establishment (C7.1)',
    userScoped: true,
  },
  'core.person_identity': {
    reason: 'Sealed identifiers belong to the person (N9)',
    userScoped: true,
  },
  'core.candidate_profiles': {
    reason: 'The seeker profile belongs to the person, not to an establishment (C2.1)',
    userScoped: true,
  },
  'core.candidate_experiences': {
    reason: 'Part of the seeker profile, owned by the person',
    userScoped: true,
  },
  'core.candidate_qualifications': {
    reason: 'Part of the seeker profile, owned by the person',
    userScoped: true,
  },
  'core.candidate_skills': {
    reason: 'Part of the seeker profile, owned by the person (C2.5)',
    userScoped: true,
  },
  'core.cv_documents': {
    reason: 'The seeker CV file record, owned by the person (C2.2, ADR-015)',
    userScoped: true,
  },
  'core.candidate_embeddings': {
    reason:
      'Derived from the seeker profile and owned by the person; exists only while matching consent is granted (T-05-07, C7.2)',
    userScoped: true,
  },
  'core.skill_embeddings': {
    reason:
      'Vectors of the platform reference skills (labels only, no personal data); every role reads, only system jobs write (T-05-07)',
    userScoped: false,
  },
  'core.scoring_configs': {
    reason:
      'Platform-wide versioned scoring configuration (no personal data); every role reads, the platform writes (T-05-08, AI-06)',
    userScoped: false,
  },
  'core.ai_jobs': {
    reason:
      'Platform jobs between core and the AI service (T-05-01); readable by system and administrator only, written by system only',
    userScoped: false,
  },
};
