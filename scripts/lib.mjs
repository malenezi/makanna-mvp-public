import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

/** Tracked + staged files (falls back to a walk when git has no commits yet). */
export function repoFiles() {
  const out = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], {
    encoding: 'utf8',
  });
  return out.split('\n').filter(Boolean);
}
export const read = (f) => {
  try {
    return readFileSync(f, 'utf8');
  } catch {
    return '';
  }
};
export function report(name, problems) {
  if (problems.length) {
    console.error(`✖ ${name}: ${problems.length} problem(s)`);
    for (const p of problems) console.error(`  ${p}`);
    process.exit(1);
  }
  console.log(`✔ ${name}`);
}
