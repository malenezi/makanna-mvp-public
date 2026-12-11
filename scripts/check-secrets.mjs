// Lightweight secret scan (CI also runs gitleaks). Blocks obvious keys and private material.
import { repoFiles, read, report } from './lib.mjs';

const RULES = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, 'private key'],
  [/AKIA[0-9A-Z]{16}/, 'AWS access key'],
  [/gh[pousr]_[A-Za-z0-9]{36,}/, 'GitHub token'],
  [/sk-[A-Za-z0-9_-]{20,}/, 'API secret key'],
  [/xox[baprs]-[A-Za-z0-9-]{10,}/, 'Slack token'],
  [/ocid1\.[a-z]+\.oc1\.[a-z0-9-]*\.[a-z0-9]{20,}/, 'OCI resource id'],
  [/(password|secret|token)\s*[:=]\s*['"][^'"\s$]{8,}['"]/i, 'hard-coded credential'],
];
const banned = (f) =>
  /(^|\/)\.env(\.(?!example$)[\w.-]+)?$/.test(f) || /\.(pem|p12|pfx|key)$/.test(f);
const problems = [];
for (const f of repoFiles()) {
  if (banned(f)) {
    problems.push(`${f}: file type must never be committed`);
    continue;
  }
  if (f === 'scripts/check-secrets.mjs' || f.startsWith('docs/')) continue;
  read(f)
    .split('\n')
    .forEach((line, i) => {
      for (const [re, what] of RULES) if (re.test(line)) problems.push(`${f}:${i + 1} ${what}`);
    });
}
report('secret scan', problems);
