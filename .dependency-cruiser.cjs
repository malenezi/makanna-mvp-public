/** Module boundaries (ADR-002): modules talk through their public index only. */
module.exports = {
  forbidden: [
    { name: 'no-circular', severity: 'error', from: {}, to: { circular: true } },
    {
      name: 'module-internals',
      severity: 'error',
      comment: 'Import another module only through its index.ts',
      from: { path: '^apps/core-api/src/modules/([^/]+)/' },
      to: {
        path: '^apps/core-api/src/modules/([^/]+)/(?!index\\.ts$)',
        pathNot: '^apps/core-api/src/modules/$1/',
      },
    },
    {
      name: 'web-no-server-code',
      severity: 'error',
      from: { path: '^apps/web' },
      to: { path: '^apps/core-api' },
    },
  ],
  options: {
    doNotFollow: { path: 'node_modules' },
    exclude: { path: '(^|/)(dist|storybook-static|\\.next|test-results)/' },
    tsPreCompilationDeps: true,
  },
};
