// Synthetic matching load test (T-05-08, AI-16: p95 < 5 s on 10,000 profiles). Development only.
//
//   SYNTHETIC_LOAD=1 OWNER_URL=postgres://ci@localhost:5432/makanna node infra/load/match-pool-10k.cjs seed 10000
//   SYNTHETIC_LOAD=1 OWNER_URL=... node infra/load/match-pool-10k.cjs run <establishmentId> 20
//
// `seed` writes synthetic seekers straight into a local database as the owner: a profile, 2–6 skills
// of the published taxonomy, matching consent, confirmed skills and a profile vector. The vector is
// the normalized sum of the skills' reference vectors (core.skill_embeddings, from the real model)
// plus small noise: realistic structure without 10,000 model calls; the input hash is computed
// exactly as core does, so the vectors are current. `run` publishes vacancies through the real
// services and times each match run end to end (request → scored) with the worker and AI service
// running. Refuses to run without SYNTHETIC_LOAD=1 or against a database not named in ALLOWED_DBS.
const CORE = require('node:path').resolve(__dirname, '../../apps/core-api');
require(require.resolve('reflect-metadata', { paths: [CORE] }));
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const ALLOWED_DBS = ['makanna', 'makanna_dev', 'makanna_load'];
const D = path.resolve(__dirname, '../../apps/core-api/dist');
const postgres = require(
  require.resolve('postgres', { paths: [path.resolve(__dirname, '../../apps/core-api')] }),
);

if (process.env.SYNTHETIC_LOAD !== '1')
  throw new Error('set SYNTHETIC_LOAD=1 (synthetic data only)');
const url = new URL(process.env.OWNER_URL ?? '');
if (!ALLOWED_DBS.includes(url.pathname.slice(1)))
  throw new Error(`database ${url.pathname} not allowed`);
const own = postgres(url.toString(), { max: 4, onnotice: () => undefined });

let seed = 20261212;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

async function seedPool(n) {
  const { embeddingInputHash } = require(`${D}/modules/matching`);
  const [v] = await own`SELECT id, code FROM ref.taxonomy_versions WHERE status = 'published'`;
  const skills =
    await own`SELECT s.code, s.name_ar, s.name_en, e.embedding::text AS e, e.model, e.model_version
    FROM ref.skills s JOIN core.skill_embeddings e ON e.skill_code = s.code AND e.taxonomy_version = ${v.code}
    WHERE s.version_id = ${v.id} ORDER BY s.code`;
  if (skills.length === 0)
    throw new Error('no skill vectors: start the worker and AI service first');
  const vecs = skills.map((s) => JSON.parse(s.e));
  const families = [...new Set(skills.map((s) => s.code.split('.')[0]))];
  const [{ version }] = await own`SELECT version FROM core.consent_purpose_versions
    WHERE purpose_code = 'matching' AND status = 'published'`;
  const cities = ['الرياض', 'جدة', 'الدمام', 'مكة المكرمة'];
  const levels = ['secondary', 'diploma', 'bachelor', 'master'];
  for (let start = 0; start < n; start += 500) {
    const rows = { p: [], s: [], c: [], e: [], q: [], x: [] };
    for (let i = start; i < Math.min(n, start + 500); i++) {
      const user = randomUUID();
      const fam = families[Math.floor(rnd() * families.length)];
      const pool = skills
        .map((s, k) => [s, k])
        .filter(([s]) => s.code.startsWith(fam + '.') || rnd() < 0.05);
      const k = 2 + Math.floor(rnd() * 5);
      const chosen = [
        ...new Map(
          Array.from({ length: k }, () => pool[Math.floor(rnd() * pool.length)]).map((x) => [
            x[0].code,
            x,
          ]),
        ).values(),
      ];
      const sum = new Array(vecs[0].length).fill(0);
      for (const [, idx] of chosen) vecs[idx].forEach((x, d) => (sum[d] += x));
      for (let d = 0; d < sum.length; d++) sum[d] += (rnd() - 0.5) * 0.02;
      const norm = Math.sqrt(sum.reduce((a, x) => a + x * x, 0));
      const hash = embeddingInputHash(
        chosen.map(([s]) => ({ kind: 'skill', ar: s.name_ar, en: s.name_en ?? '' })),
      );
      rows.p.push({
        user_id: user,
        city: cities[Math.floor(rnd() * cities.length)],
        skills_confirmed_at: new Date(),
      });
      for (const [s] of chosen)
        rows.s.push({
          user_id: user,
          skill_code: s.code,
          source: 'self_added',
          taxonomy_version: v.code,
        });
      rows.c.push({ user_id: user, purpose_code: 'matching', version, action: 'granted' });
      rows.e.push({
        user_id: user,
        model: skills[0].model,
        model_version: skills[0].model_version,
        provider: 'local-onnx',
        input_format: 'embedding-input-v1',
        input_hash: hash,
        embedding: `[${sum.map((x) => (x / norm).toFixed(7)).join(',')}]`,
        job_id: randomUUID(),
      });
      rows.q.push({ user_id: user, level: levels[Math.floor(rnd() * levels.length)] });
      const years = Math.floor(rnd() * 12);
      rows.x.push({
        user_id: user,
        title: 'خبرة تركيبية',
        start_month: `${2025 - years}-01-01`,
        is_current: true,
      });
    }
    await own.begin(async (tx) => {
      await tx`INSERT INTO core.candidate_profiles ${tx(rows.p)}`;
      await tx`INSERT INTO core.candidate_skills ${tx(rows.s)}`;
      await tx`INSERT INTO core.consent_records ${tx(rows.c)}`;
      await tx`INSERT INTO core.candidate_embeddings ${tx(rows.e)}`;
      await tx`INSERT INTO core.candidate_qualifications ${tx(rows.q)}`;
      await tx`INSERT INTO core.candidate_experiences ${tx(rows.x)}`;
    });
    process.stdout.write(`seeded ${Math.min(n, start + 500)}\n`);
  }
  await own`ANALYZE core.candidate_embeddings`;
}

async function run(establishmentId, count) {
  const { NestFactory } = require(require.resolve('@nestjs/core', { paths: [CORE] }));
  const { AppModule } = require(`${D}/app.module`);
  const { VacancyService } = require(`${D}/modules/vacancies`);
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error'] });
  const vac = app.get(VacancyService);
  const hr = {
    userId: randomUUID(),
    roles: ['employer_delegate'],
    establishmentId,
    requestId: null,
  };
  const occ =
    await own`SELECT o.code, array_agg(s.code ORDER BY s.code) AS skills FROM ref.occupations o
    JOIN ref.taxonomy_versions v ON v.id = o.version_id AND v.status = 'published'
    JOIN ref.skills s ON s.version_id = o.version_id AND s.family_code = o.family_code
    GROUP BY o.code ORDER BY o.code`;
  const times = [];
  const [{ n: pool }] = await own`SELECT count(*)::int AS n FROM core.matching_pool`;
  for (let i = 0; i < count; i++) {
    const o = occ[i % occ.length];
    const v = await vac.create(hr, {
      title: `وظيفة تركيبية ${i + 1}`,
      description:
        'وصف تركيبي لوظيفة اختبار الحمل، يتضمن المهام والمتطلبات الأساسية بطول كافٍ للنشر في المنصة.',
      city: 'الرياض',
      contractType: 'full_time',
      experienceMin: 2 + (i % 4),
      qualificationLevel: 'bachelor',
    });
    await vac.setClassification(hr, v.id, { occupationCode: o.code });
    await vac.setSkills(hr, v.id, {
      skills: o.skills.slice(0, 4).map((code, k) => ({
        code,
        importance: k < 2 ? 'required' : 'preferred',
        source: 'added',
      })),
    });
    await vac.confirm(hr, v.id);
    const t0 = Date.now();
    await vac.transition(hr, v.id, 'publish', undefined);
    let embedded = null,
      run = null;
    for (let k = 0; k < 600; k++) {
      [run] =
        await own`SELECT status, recalled, scored, created_at, released_at, completed_at, filter_log
        FROM core.match_runs WHERE vacancy_id = ${v.id} ORDER BY created_at DESC LIMIT 1`;
      if (run && embedded === null) embedded = new Date(run.created_at).getTime() - t0;
      if (run && ['scored', 'failed'].includes(run.status)) break;
      await new Promise((r) => setTimeout(r, 50));
    }
    const total = new Date(run.completed_at).getTime() - new Date(run.created_at).getTime();
    times.push({
      vacancy: i + 1,
      status: run.status,
      recalled: run.recalled,
      scored: run.scored,
      vacancyEmbeddingMs: embedded,
      matchRunMs: total,
      releaseMs: new Date(run.released_at) - new Date(run.created_at),
    });
    process.stdout.write(`${JSON.stringify(times.at(-1))}\n`);
  }
  const sorted = times.map((t) => t.matchRunMs).sort((a, b) => a - b);
  const p = (q) => sorted[Math.min(sorted.length - 1, Math.ceil(q * sorted.length) - 1)];
  console.log(
    JSON.stringify({
      pool,
      runs: times.length,
      failed: times.filter((t) => t.status !== 'scored').length,
      matchRunMs: { p50: p(0.5), p95: p(0.95), max: sorted.at(-1) },
    }),
  );
  await app.close();
}

(async () => {
  const [cmd, a, b] = process.argv.slice(2);
  if (cmd === 'seed') await seedPool(Number(a ?? 10000));
  else if (cmd === 'run') await run(a, Number(b ?? 20));
  else throw new Error('usage: seed <n> | run <establishmentId> <count>');
  await own.end();
  process.exit(0);
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
