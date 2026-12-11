// T-01-10 module template: pnpm new:module <name> creates a core-api module with its public index.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';

const name = process.argv[2];
if (!name || !/^[a-z][a-z-]*$/.test(name)) {
  console.error('usage: pnpm new:module <kebab-name>');
  process.exit(1);
}
const dir = `apps/core-api/src/modules/${name}`;
if (existsSync(dir)) {
  console.error(`${dir} exists`);
  process.exit(1);
}
const Pascal = name.replace(/(^|-)(\w)/g, (_, __, c) => c.toUpperCase());
mkdirSync(`${dir}/domain`, { recursive: true });
mkdirSync(`${dir}/http`, { recursive: true });
writeFileSync(
  `${dir}/${name}.module.ts`,
  `import { Module } from '@nestjs/common';\n\n@Module({ controllers: [], providers: [] })\nexport class ${Pascal}Module {}\n`,
);
writeFileSync(
  `${dir}/index.ts`,
  `// Public surface of the ${name} module. Other modules import only from here.\nexport { ${Pascal}Module } from './${name}.module';\n`,
);
writeFileSync(
  `${dir}/README.md`,
  `# ${name}\n\nOwner: TBD. Requirements: TBD (link doc 02 rows). Every state change writes an audit event (BR-08).\n`,
);
console.log(`created ${dir}`);
