# Build from the repository root: docker build -f apps/api/Dockerfile .
# The same image runs the API, the worker and the database migrations.
FROM node:24-alpine AS base
RUN apk add --no-cache openssl
WORKDIR /repo

FROM base AS build
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY apps/api/package.json apps/api/
COPY packages/shared/package.json packages/shared/
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile --store-dir /pnpm/store --filter "@almafarms/api..."
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm --filter @almafarms/shared build \
  && pnpm --filter @almafarms/api generate \
  && pnpm --filter @almafarms/api build \
  && pnpm --filter @almafarms/api deploy --legacy --prod --store-dir /pnpm/store /out

FROM base
ARG APP_VERSION=dev
ENV NODE_ENV=production APP_VERSION=$APP_VERSION
WORKDIR /app
COPY --from=build /out ./
# A new volume mounted here takes over this owner.
RUN mkdir -p /data/documents && chown node:node /data/documents && chmod 700 /data/documents
USER node
EXPOSE 4000
CMD ["node", "--import", "./dist/instrument.js", "dist/main.js"]
