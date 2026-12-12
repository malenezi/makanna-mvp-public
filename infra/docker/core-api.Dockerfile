# Core API and outbox worker image (same image, different command). No credentials are baked in.
# Migrations run with `node dist/db/migrate.js` and the owner's DATABASE_URL.
FROM node:22-slim AS build
# Optional build secret "build_ca": a CA bundle for build hosts behind a TLS-inspecting proxy. Unused in CI.
RUN corepack enable
WORKDIR /repo
COPY . .
RUN --mount=type=secret,id=build_ca,required=false \
    if [ -s /run/secrets/build_ca ]; then export NODE_EXTRA_CA_CERTS=/run/secrets/build_ca; fi \
 && pnpm install --frozen-lockfile && pnpm --filter @makanna/core-api... build \
 && pnpm --filter @makanna/core-api --prod deploy --legacy /out \
 && cp -r apps/core-api/dist /out/dist && mkdir -p /out/src/db /out/data \
 && cp -r apps/core-api/src/db/migrations /out/src/db/ && cp -r data/reference /out/data/reference

FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --from=build /out .
RUN mkdir -p /var/lib/makanna && chown node:node /var/lib/makanna
USER node
EXPOSE 3001
HEALTHCHECK --interval=10s --timeout=3s --retries=30 CMD ["node", "-e", "fetch('http://127.0.0.1:'+(process.env.PORT||3001)+'/health/live').then(r=>process.exit(r.ok?0:1),()=>process.exit(1))"]
CMD ["node", "dist/main.js"]
