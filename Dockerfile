# syntax=docker/dockerfile:1
FROM node:22-bookworm-slim AS base
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates && rm -rf /var/lib/apt/lists/*

FROM base AS deps
COPY package.json package-lock.json ./
RUN npm ci

# Migrationen und wiederkehrende Aufgaben brauchen Prisma-CLI und Skripte, die Anwendung selbst nicht.
FROM deps AS tools
COPY prisma ./prisma
RUN npx prisma generate
COPY tsconfig.json ./
COPY lib ./lib
COPY scripts ./scripts
COPY docker/jobs.sh ./docker/jobs.sh
USER node

FROM deps AS build
COPY . .
RUN npx prisma generate && NEXT_OUTPUT=standalone npm run build

FROM base AS app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
CMD ["node", "server.js"]
