// No AI provider or model name in any non-admin surface (doc 17 §8, MS-3 criterion 7): the web app,
// the UI package and the message catalogues may not name a provider, a model family or a model id.
// Explanations say «مطابقة آلية يراجعها مختص». Admin configuration screens, when built, live under
// apps/web/src/app/[locale]/(admin)/ and are the only allowed place.
import { repoFiles, read, report } from './lib.mjs';

const NAMES =
  /\b(openai|chatgpt|gpt-?\d|anthropic|claude|gemini|bard|llama|mistral|mixtral|cohere|qwen|jais|allam|deepseek|bge-?m3|baai|camel-?lab|camelbert|dslim|hugging\s?face|ollama|bedrock|vertex\s?ai|azure\s?openai)\b/i;
const files = repoFiles().filter(
  (f) =>
    /^(apps\/web\/src|packages\/ui\/src|packages\/i18n\/messages)\//.test(f) &&
    !/\/\(admin\)\//.test(f) &&
    /\.(tsx?|json|mdx?|css)$/.test(f),
);
const problems = [];
for (const f of files) {
  const lines = read(f).split('\n');
  lines.forEach((line, i) => {
    const m = line.match(NAMES);
    if (m) problems.push(`${f}:${i + 1}: names an AI provider or model (${m[0]})`);
  });
}
report(`provider-name scan (${files.length} files)`, problems);
