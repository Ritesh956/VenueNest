# ── Stage 1: install dependencies ────────────────────────────────────────────
FROM node:22-alpine AS deps

RUN corepack enable

WORKDIR /app

# Copy manifests only — this layer is cached until these files change
COPY package.json pnpm-lock.yaml ./

RUN pnpm install --frozen-lockfile


# ── Stage 2: build ────────────────────────────────────────────────────────────
FROM node:22-alpine AS builder

ENV NEXT_TELEMETRY_DISABLED=1

RUN corepack enable

WORKDIR /app

# Re-use the dep layer from stage 1
COPY --from=deps /app/node_modules ./node_modules

# Copy source
COPY . .

# NEXT_PUBLIC_* vars are inlined at compile time — must arrive as a build ARG.
# The browser calls this URL directly, so it must be a host-reachable address,
# not an internal Docker network hostname.
ARG NEXT_PUBLIC_API_URL
ENV NEXT_PUBLIC_API_URL=${NEXT_PUBLIC_API_URL}

RUN pnpm build


# ── Stage 3: runtime ──────────────────────────────────────────────────────────
FROM node:22-alpine AS runner

ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1

# wget is used by the HEALTHCHECK — available by default on Alpine
RUN apk add --no-cache wget

# Non-root user — never run as root in production
RUN addgroup --system nextjs && adduser --system --ingroup nextjs nextjs

WORKDIR /app

# next build --output standalone produces a self-contained server at .next/standalone/
# Static assets and public files must be copied in separately.
COPY --from=builder --chown=nextjs:nextjs /app/.next/standalone ./
COPY --from=builder --chown=nextjs:nextjs /app/.next/static    ./.next/static
COPY --from=builder --chown=nextjs:nextjs /app/public          ./public

USER nextjs

EXPOSE 3000

ENV PORT=3000
ENV HOSTNAME="0.0.0.0"

HEALTHCHECK --interval=30s --timeout=10s --start-period=30s --retries=3 \
    CMD wget -qO- http://localhost:3000/ || exit 1

CMD ["node", "server.js"]
