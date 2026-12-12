import 'reflect-metadata';
import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { AppModule } from '../../src/app.module';
import { configureApp } from '../../src/bootstrap';
import { SQL, type Sql } from '../../src/db/database';
import { TOKEN_VERIFIER, type TokenVerifier } from '../../src/modules/identity-access';

/** The real application module with test keys and, optionally, the test database connection. */
export async function buildApp(
  verifier: TokenVerifier,
  sql?: Sql,
  extraControllers: unknown[] = [],
  overrides: Array<{ token: unknown; value: unknown }> = [],
): Promise<INestApplication> {
  let builder = Test.createTestingModule({
    imports: [AppModule],
    controllers: extraControllers as never[],
  })
    .overrideProvider(TOKEN_VERIFIER)
    .useValue(verifier);
  if (sql) builder = builder.overrideProvider(SQL).useValue(sql);
  for (const o of overrides)
    builder = builder.overrideProvider(o.token as string).useValue(o.value);
  const mod = await builder.compile();
  const app = configureApp(mod.createNestApplication({ logger: false }));
  await app.init();
  return app;
}
