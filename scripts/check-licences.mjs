// Licence check for the JavaScript production dependencies (pnpm licenses list --prod), against
// docs/governance/licence-exceptions.json: allowed licences pass; anything else must be listed there
// with status "approved". Usage: node scripts/check-licences.mjs [inventory.json]. Exit 1 otherwise.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';

const policy = JSON.parse(
  readFileSync(new URL('../docs/governance/licence-exceptions.json', import.meta.url)),
);
const allowed = new Set(policy.allowed);
const exceptions = new Map(
  policy.exceptions.filter((e) => e.ecosystem === 'js').map((e) => [e.package, e]),
);
const listed = JSON.parse(
  execFileSync('pnpm', ['licenses', 'list', '--prod', '--json'], {
    encoding: 'utf8',
    maxBuffer: 64 << 20,
  }),
);
const inventory = [];
const problems = [];
for (const [licence, pkgs] of Object.entries(listed)) {
  const parts = licence.split(/\s+(?:OR|AND)\s+/).map((p) => p.replace(/[()]/g, '').trim());
  const ok = parts.every((p) => allowed.has(p));
  for (const p of pkgs) {
    const ex = exceptions.get(p.name);
    const status = ok ? 'allowed' : ex ? ex.status : 'unlisted';
    for (const version of p.versions ?? [p.version])
      inventory.push({ package: p.name, version, licence, status });
    if (status !== 'allowed' && status !== 'approved')
      problems.push(`${p.name}: ${licence} (${status})`);
  }
}
if (process.argv[2]) writeFileSync(process.argv[2], JSON.stringify(inventory, null, 2) + '\n');
console.log(`${inventory.length} production package versions checked`);
for (const p of problems) console.log('LICENCE_NOT_APPROVED:', p);
process.exit(problems.length ? 1 : 0);
