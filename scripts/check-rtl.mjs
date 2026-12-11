// T-02-10 RTL lint: physical CSS properties are banned in UI code; use logical ones (arabic-ui skill).
import { repoFiles, read, report } from './lib.mjs';

const RULES = [
  [/(?<![-\w])(margin|padding)-(left|right)\s*:/, 'use margin/padding-inline-start/end'],
  [/(?<![-\w])(left|right)\s*:\s*[^;]+;/, 'use inset-inline-start/end'],
  [/text-align\s*:\s*(left|right)/, 'use text-align: start/end'],
  [/border-(left|right)(-\w+)?\s*:/, 'use border-inline-start/end'],
  [/float\s*:\s*(left|right)/, 'use float: inline-start/end'],
  [/\b(ml|mr|pl|pr|left|right)-\d/, 'use Tailwind logical utilities (ms-/me-/ps-/pe-/start-/end-)'],
];
const files = repoFiles().filter(
  (f) => /^(apps\/web|packages\/ui)\/.*\.(css|tsx|ts)$/.test(f) && !f.includes('.test.'),
);
const problems = [];
for (const f of files) {
  read(f)
    .split('\n')
    .forEach((line, i) => {
      for (const [re, hint] of RULES) if (re.test(line)) problems.push(`${f}:${i + 1} ${hint}`);
    });
}
report(`RTL lint (${files.length} files)`, problems);
