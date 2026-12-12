-- T-04-03 / T-04-04: versioned reference data (M05). Shared by every tenant, read-only for the
-- application; written only by the importer (owner connection, audited). Taxonomy choice is OD-06
-- (open): the schema holds any versioned taxonomy; the repository ships a development sample only.

-- Arabic search normalization, identical to packages/i18n normalizeArabic (parity tested).
CREATE FUNCTION ref.normalize_ar(t text) RETURNS text
LANGUAGE sql IMMUTABLE PARALLEL SAFE AS $$
  SELECT lower(regexp_replace(trim(
    translate(
      regexp_replace(normalize(coalesce(t, ''), NFC), '[ؐ-ًؚ-ٰٟۖ-ۭـ]', '', 'g'),
      'إأآٱىةؤئ٠١٢٣٤٥٦٧٨٩', 'اااايهوي0123456789')
  ), '\s+', ' ', 'g'))
$$;

CREATE TABLE ref.taxonomy_versions (
  id serial PRIMARY KEY,
  code text NOT NULL UNIQUE,
  label text NOT NULL,
  source text NOT NULL,
  -- True for development samples; the web shows no taxonomy name to seekers or employers (OD-06).
  sample boolean NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'retired')),
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
-- At most one published version at a time.
CREATE UNIQUE INDEX taxonomy_versions_one_published ON ref.taxonomy_versions ((status)) WHERE status = 'published';

CREATE TABLE ref.job_families (
  version_id int NOT NULL REFERENCES ref.taxonomy_versions(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text,
  search_text text GENERATED ALWAYS AS (ref.normalize_ar(name_ar || ' ' || coalesce(name_en, ''))) STORED,
  PRIMARY KEY (version_id, code)
);

CREATE TABLE ref.occupations (
  version_id int NOT NULL,
  code text NOT NULL,
  family_code text NOT NULL,
  name_ar text NOT NULL,
  name_en text,
  search_text text GENERATED ALWAYS AS (ref.normalize_ar(name_ar || ' ' || coalesce(name_en, '') || ' ' || code)) STORED,
  PRIMARY KEY (version_id, code),
  FOREIGN KEY (version_id, family_code) REFERENCES ref.job_families(version_id, code)
);

CREATE TABLE ref.skills (
  version_id int NOT NULL REFERENCES ref.taxonomy_versions(id),
  code text NOT NULL,
  family_code text,
  name_ar text NOT NULL,
  name_en text,
  search_text text GENERATED ALWAYS AS (ref.normalize_ar(name_ar || ' ' || coalesce(name_en, ''))) STORED,
  PRIMARY KEY (version_id, code),
  FOREIGN KEY (version_id, family_code) REFERENCES ref.job_families(version_id, code)
);

CREATE TABLE ref.economic_activities (
  version_id int NOT NULL REFERENCES ref.taxonomy_versions(id),
  code text NOT NULL,
  name_ar text NOT NULL,
  name_en text,
  search_text text GENERATED ALWAYS AS (ref.normalize_ar(name_ar || ' ' || coalesce(name_en, ''))) STORED,
  PRIMARY KEY (version_id, code)
);

-- C3.7: localization decisions per occupation; guidance only, always shown with source and update date.
CREATE TABLE ref.localization_decisions (
  version_id int NOT NULL,
  occupation_code text NOT NULL,
  ratio_percent numeric(5,2) CHECK (ratio_percent IS NULL OR (ratio_percent >= 0 AND ratio_percent <= 100)),
  establishment_threshold int CHECK (establishment_threshold IS NULL OR establishment_threshold >= 0),
  effective_date date NOT NULL,
  source text NOT NULL,
  source_updated date NOT NULL,
  PRIMARY KEY (version_id, occupation_code, effective_date),
  FOREIGN KEY (version_id, occupation_code) REFERENCES ref.occupations(version_id, code)
);

CREATE INDEX occupations_search ON ref.occupations (version_id, search_text text_pattern_ops);
CREATE INDEX skills_search ON ref.skills (version_id, search_text text_pattern_ops);

GRANT SELECT ON ref.taxonomy_versions, ref.job_families, ref.occupations, ref.skills,
  ref.economic_activities, ref.localization_decisions TO app_rw, app_reporting;
GRANT EXECUTE ON FUNCTION ref.normalize_ar(text) TO app_rw, app_reporting;
