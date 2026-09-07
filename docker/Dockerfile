# ═══════════════════════════════════════════════════════════════════════════
# MASTHEAD — single image, three roles (web / worker / scheduler via CMD)
# ═══════════════════════════════════════════════════════════════════════════

FROM oven/bun:1.2 AS builder
WORKDIR /app

COPY package.json bun.lock* ./
COPY prisma ./prisma
RUN bun install

COPY . .
ENV NEXT_TELEMETRY_DISABLED=1
RUN bunx prisma generate --schema prisma/schema.prisma \
  && bun run build

FROM node:22-bookworm-slim AS runner
RUN apt-get update -y \
  && apt-get install -y --no-install-recommends openssl curl ca-certificates \
  && rm -rf /var/lib/apt/lists/*

WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0

COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/.next/standalone ./.next/standalone
COPY --from=builder /app/.next/static ./.next/standalone/.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/prisma ./prisma
COPY --from=builder /app/src ./src
COPY --from=builder /app/services ./services
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY docker/entrypoint.sh ./entrypoint.sh
RUN chmod +x entrypoint.sh

EXPOSE 3000
ENTRYPOINT ["./entrypoint.sh"]
CMD ["web"]
