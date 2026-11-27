# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim@sha256:be979e5523c76fa4d5ca4ebd3099078f220aa47ec39c48ad5b5df9314debd6eb AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN corepack enable && corepack prepare pnpm@9.15.4 --activate
COPY package.json pnpm-lock.yaml .npmrc ./

FROM base AS dependencies
RUN --mount=type=cache,target=/pnpm/store pnpm install --frozen-lockfile --store-dir /pnpm/store

FROM dependencies AS tools
ENV COREPACK_HOME=/opt/corepack DOTENV_CONFIG_QUIET=true
COPY --from=base --chown=node:node /root/.cache/node/corepack /opt/corepack
COPY tsconfig.json drizzle.config.ts ./
COPY lib/ ./lib/
COPY types/ ./types/
COPY scripts/ ./scripts/
USER node
CMD ["pnpm", "db:migrate"]

FROM dependencies AS build
COPY tsconfig.json next-env.d.ts next.config.mjs postcss.config.mjs middleware.ts instrumentation.ts ./
COPY app/ ./app/
COPY components/ ./components/
COPY hooks/ ./hooks/
COPY lib/ ./lib/
COPY public/ ./public/
COPY types/ ./types/
# A syntactically valid placeholder lets Next load server modules during compilation.
RUN DATABASE_URL=postgres://build:build@127.0.0.1:1/build USE_MOCK_DB=false pnpm build

FROM base AS production-dependencies
RUN --mount=type=cache,target=/pnpm/store pnpm install --prod --frozen-lockfile --store-dir /pnpm/store

FROM base AS portal
ENV NODE_ENV=production
COPY --from=production-dependencies /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/.next ./.next
COPY --from=build /app/public ./public
COPY --from=build /app/next.config.mjs ./
USER node
EXPOSE 3000
CMD ["node", "node_modules/next/dist/bin/next", "start", "--hostname", "0.0.0.0", "--port", "3000"]
