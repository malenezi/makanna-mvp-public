# Matcher A05 (T-05-08, 12 Dec 2026)

**Evidence level: local runs on synthetic data in the build container, not CI.** GitHub Actions still refuses every job for billing; the checks below must rerun in CI before T-05-08 can be marked Completed.

Task (doc 13): "Matcher A05: logged hard filters, HNSW recall, composite score (5 components, versioned weights), feature allow-list, determinism". Criteria: "Same inputs ⇒ same ranking; protected attributes rejected; p95 < 5 s @ 10k synthetic". Requirements C4.1, C4.2, BR-03, BR-07, AI-04, AI-06, AI-07, AI-16.

## How a run works

1. A vacancy's vector is stored from its current input (T-05-07). Core then records `vacancy.embedding_stored`, and M06 opens a **match run**. The run fixes the active scoring configuration, and any earlier open run for the vacancy is superseded.
2. **Pool (BR-05).** `core.matching_pool` holds seekers whose matching consent stands now and whose skills are confirmed. A withdrawal removes the seeker at once.
3. **Eligibility checks (BR-07).** Location, experience and qualification are evaluated for every seeker in the pool and counted per run in `filter_log`. They are also recorded per recalled seeker. **Flag only by default**, by Prof. Mamdouh's decision of 12 Dec 2026 (10:10 UTC): nobody is left out until the Client decides. `exclude` mode exists as a configuration setting. Required certification has no data in the profile, so no check exists for it. Localization eligibility is not configured (no nationality data, and it would need a Client decision).
4. **Recall.** The 200 nearest profiles (configurable) of the vacancy's model come from pgvector. Ordering is by cosine distance, with ties broken by person id. A profile vector made from an older skill list is dropped and counted (`stale`), never scored.
5. **Release.** Core sends the AI service a pseudonymous candidate list on a signed call. Each ref is a SHA-256 of vacancy and person, stable across reruns. Only allow-listed features are sent: skills, similarity, experience years, qualification rank, language ranks and check results. No name, contact, city text, title, description, age, gender or nationality is sent. Reference-skill similarities at or above the related-skill threshold come with the list.
6. **Score (BR-03, ADR-012).** `makanna_ai/matching/scorer.py` is pure Python, with no model call, no randomness and no clock. It computes five components with versioned weights:

   | Component | Weight |
   |---|---|
   | Required coverage | 0.35 |
   | Preferred coverage | 0.15 |
   | Semantic similarity | 0.25 |
   | Experience relevance | 0.15 |
   | Qualifications and languages | 0.10 |

   These weights are provisional (design §5). A component the vacancy does not use is "not applicable", and the other weights are rescaled. A related skill earns 0.5 credit when its reference vectors are at least 0.85 similar; both values are provisional. That threshold is set high because single skill labels separate weakly (T-05-07 evidence). Ranking is deterministic: composite, then required coverage, then similarity, then ref.
7. **Store.** Core accepts exactly one result per released ref, with ranks 1..n in score order, every component in [0, 1] or null, and the run's configuration version. Matching consent is checked again at this point: a seeker who withdrew since the release is marked `consent_withdrawn` and not ranked. The audit entry records the scorer, configuration and embedding model versions and the counts.

Results wait for a reviewer. Tables are platform-only until review assignments (T-06-04); employers never read them (BR-01). Nothing moves an application or rejects anyone (BR-02): "below threshold" (0.40, provisional, OD-07) is a label for the reviewer.

## Feature allow-list (AI-07)

The scorer reads only named keys. **Any other key fails the whole run**, with `PROTECTED_ATTRIBUTE` for 17 named protected attributes and identifiers (gender, sex, age, birth date, nationality, marital status, religion, disability, health, photo, name, email, phone, national id, user id…) and `FEATURE_NOT_ALLOWED` for anything else, on either the vacancy or a candidate. Core's release is allow-listed by construction, and the contract (`MatchInput`) sets `additionalProperties: false`.

## Tests (local)

- **AI:** `tests/test_matcher.py` (32): full fit scores 1; weights follow the configuration; related credit only above the threshold; not-applicable components rescale; same input gives the same ranking whatever the order (300 candidates, shuffled) and the same hash; tie-breaks; every protected attribute fails the run; unknown features fail on either side; filters are carried, never scored, and nobody is dropped; below threshold is a label; invalid configuration refused; malformed values and duplicate refs refused; job maps failures to codes and returns counts only. Full AI suite: 371 passed, 7 skipped (with the real NER and embedding models).
- **Core:**
  - `test/match-run-domain.test.ts` (3): stable, non-reversible refs; result validation.
  - `test/integration/match-runs.int.test.ts` (9): stored vacancy vector → one run with the active configuration; only consented, confirmed seekers released, pseudonymous, allow-listed keys, no title, city or ids; every check evaluated and logged, flag mode excludes nobody; re-release identical; incomplete, reordered or foreign results refused; withdrawal between release and storage marked, not scored, and audited; employers and reviewers read nothing and no application exists; stale vector dropped and counted; closed vacancy refuses its open run.
  - Tenancy harness: fixtures for `match_runs` and `match_results`; `scoring_configs` registered as platform data.
  - Full suites: unit 469, integration 196.

## Load test: 10,000 synthetic profiles (AI-16)

`infra/load/match-pool-10k.cjs` seeds a local database as the owner and refuses to run without `SYNTHETIC_LOAD=1` or on other databases. It writes 10,000 synthetic seekers: 2–6 skills mostly from one family, matching consent, confirmed skills, a city, a qualification and experience. Each profile vector is the normalized sum of its skills' **real BGE-M3 reference vectors** plus small noise, so no 10,000 model calls are needed. The input hashes are exact, so no vector is stale. It then publishes 20 vacancies through the real services, with the real worker and the real AI service, and times each run.

| Measure (20 runs, pool 10,010) | p50 | p95 | max |
|---|---|---|---|
| Match run, requested → scored | 0.96 s | **1.11 s** | 1.17 s |
| of which core release (checks, recall, features) | | 0.57 s | |
| Publish → scored, including the vacancy's BGE-M3 embedding | 2.44 s | **2.67 s** | 3.11 s |

All 20 runs scored 200 candidates and none failed. Ranking signal: the top 10 held 81 % of the vacancy's required skills on average, against 9.9 % across the whole pool. This shows the pipeline ranks sensibly on synthetic data. It is not a quality metric: P@5 and NDCG@10 come from the harness (T-05-10).

**Recall plan.** Without filters, the planner uses the HNSW index: 200 neighbours from 10,010 vectors in 3 ms. Joined to the consent pool, it prefers an exact distance sort at this size (137 ms), which returns the true nearest neighbours. HNSW iterative scan is enabled for when it takes over. The plan must be checked again at production pool sizes (load tests in T-11).

Run folder (not committed): `/tmp/evidence/ms3-t0508/` (`load-run.jsonl`, `quality.txt`).

## Limits and open items

- The weights, the related-skill threshold and credit, the below-threshold value and the recall size are **provisional configuration** (`core.scoring_configs`, `scoring-v0-provisional`). They are not calibrated, and the Client decides them (AI-06, OD-07, OD-12). The administrator screen for versions is AD-06 (MS-4).
- Eligibility checks are flag-only until the Client decides, and none can be set from a screen yet.
- Explanations (≥ 3 grounded reasons per result) are T-05-09. Reviewer reading and assignments are T-06-04. Rematch triggers are T-06-03.
- Quality metrics come from the harness (T-05-10). Independent evaluation is CF-13 (deferred).
- Local evidence only. CI, CodeQL, secret scanning, SBOM and licence checks have not run.
