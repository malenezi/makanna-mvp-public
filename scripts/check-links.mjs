// Checks every relative Markdown link: the target file exists and, for #anchors, the heading exists.
import { existsSync, statSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';
import { read, repoFiles, report } from './lib.mjs';

/** GitHub-style heading slug. */
const slug = (h) =>
  h
    .trim()
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/[`*_~[\]()]/g, '')
    .replace(/[^\p{L}\p{N}\s-]/gu, '')
    .replace(/\s/g, '-');

const anchorCache = new Map();
function anchors(file) {
  if (!anchorCache.has(file)) {
    const seen = new Map();
    const set = new Set();
    let inCode = false;
    for (const line of read(file).split('\n')) {
      if (line.startsWith('```')) inCode = !inCode;
      const m = !inCode && line.match(/^#{1,6}\s+(.*)$/);
      if (!m) continue;
      const base = slug(m[1]);
      const n = seen.get(base) ?? 0;
      seen.set(base, n + 1);
      set.add(n ? `${base}-${n}` : base);
    }
    anchorCache.set(file, set);
  }
  return anchorCache.get(file);
}

const problems = [];
const mdFiles = repoFiles().filter((f) => f.endsWith('.md') && !f.includes('node_modules/'));
for (const file of mdFiles) {
  let inCode = false;
  read(file)
    .split('\n')
    .forEach((line, i) => {
      if (line.startsWith('```')) inCode = !inCode;
      if (inCode) return;
      for (const m of line.matchAll(/\]\(([^)\s]+)\)/g)) {
        const target = m[1];
        if (/^(https?:|mailto:)/.test(target)) continue;
        const [path, anchor] = target.split('#');
        const resolved = path ? normalize(join(dirname(file), decodeURI(path))) : file;
        if (path && !existsSync(resolved)) {
          problems.push(`${file}:${i + 1} missing target ${target}`);
          continue;
        }
        if (anchor && resolved.endsWith('.md') && statSync(resolved).isFile()) {
          if (!anchors(resolved).has(anchor.toLowerCase())) {
            problems.push(`${file}:${i + 1} missing anchor ${target}`);
          }
        }
      }
    });
}
report(`markdown links (${mdFiles.length} files)`, problems);
