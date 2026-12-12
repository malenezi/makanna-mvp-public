import { Global, Module } from '@nestjs/common';
import { loadConfig } from '../config';
import { SQL, type Sql, createSql } from './database';

/** Without DATABASE_URL every query fails at once with a clear error instead of hanging on a connection. */
function unconfigured(): Sql {
  const fail = () => {
    throw new Error('database not configured (DATABASE_URL is not set)');
  };
  // Framework introspection (lifecycle hooks, promise checks) must see plain undefined, not a throw.
  const inert = new Set([
    'then',
    'onModuleInit',
    'onApplicationBootstrap',
    'onModuleDestroy',
    'beforeApplicationShutdown',
    'onApplicationShutdown',
  ]);
  return new Proxy(fail, {
    get: (_t, prop) => (typeof prop === 'symbol' || inert.has(prop) ? undefined : fail),
    apply: fail,
  }) as unknown as Sql;
}

@Global()
@Module({
  providers: [
    {
      provide: SQL,
      useFactory: () => {
        const url = loadConfig().databaseUrl;
        return url ? createSql(url) : unconfigured();
      },
    },
  ],
  exports: [SQL],
})
export class DatabaseModule {}
