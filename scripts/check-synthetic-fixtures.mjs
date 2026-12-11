// Fixture scan: data files must be synthetic. Real-looking Saudi IDs, phones outside the reserved range,
// or emails outside .test/.invalid/example.* fail the build (doc 21 §6, synthetic data only).
import { repoFiles, read, report } from './lib.mjs';

const luhn = (d) =>
  [...d].reverse().reduce((s, c, i) => {
    let n = +c;
    if (i % 2) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    return s + n;
  }, 0) %
    10 ===
  0;
const files = repoFiles().filter(
  (f) =>
    /^(data|apps\/.*\/(fixtures|seeds?)|.*\/__fixtures__)\/.*\.(json|csv|ya?ml|sql)$/.test(f) ||
    /^data\//.test(f),
);
const problems = [];
for (const f of files) {
  const text = read(f);
  for (const m of text.matchAll(/\b[12]\d{9}\b/g))
    if (luhn(m[0]))
      problems.push(`${f}: national/iqama ID pattern with valid checksum (${m[0].slice(0, 3)}…)`);
  for (const m of text.matchAll(/(?:\+966|00966|\b0)5\d{8}\b/g))
    if (!/^(\+966|00966|0)50000/.test(m[0])) problems.push(`${f}: phone outside reserved range`);
  for (const m of text.matchAll(/[\w.+-]+@([\w-]+\.)+[a-z]{2,}/gi))
    if (!/\.(test|invalid|example)$|@example\.(com|org|net)$/i.test(m[0]))
      problems.push(`${f}: non-reserved email domain`);
}
report(`synthetic fixture scan (${files.length} files)`, problems);
