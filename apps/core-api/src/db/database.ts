import postgres from 'postgres';

/** postgres.js handle. The app connects with a non-owner role so row-level security always applies (ADR-005). */
export type Sql = postgres.Sql;
export type Tx = postgres.TransactionSql;
/** Either the pool or an open transaction. Writers that must join the business transaction take this. */
export type Queryable = Sql | Tx;

export const SQL = Symbol('SQL');

export function createSql(url: string, max = 10): Sql {
  return postgres(url, { max, onnotice: () => undefined, transform: { undefined: null } });
}
