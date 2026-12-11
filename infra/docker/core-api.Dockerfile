FROM node:22-slim AS build
RUN corepack enable
WORKDIR /repo
COPY . .
RUN pnpm install --frozen-lockfile && pnpm --filter @makanna/core-api... build

FROM node:22-slim
WORKDIR /repo
COPY --from=build /repo .
USER node
CMD ["pnpm", "--filter", "@makanna/core-api", "start"]
