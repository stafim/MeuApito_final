FROM node:20-alpine AS base
RUN apk add --no-cache ffmpeg python3 make g++ libc6-compat
WORKDIR /app

FROM base AS deps
COPY package.json package-lock.json* ./
RUN npm ci

FROM base AS builder
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM base AS runner
ENV NODE_ENV=production
ENV PORT=5000

COPY --from=deps /app/node_modules ./node_modules
COPY --from=builder /app/dist ./dist
COPY --from=builder /app/package.json ./package.json
COPY --from=builder /app/shared ./shared
COPY --from=builder /app/scripts ./scripts
COPY --from=builder /app/drizzle.config.ts ./drizzle.config.ts
COPY --from=builder /app/tsconfig.json ./tsconfig.json
COPY --from=builder /app/public ./public

RUN mkdir -p /app/uploads/videos /app/uploads/highlights /app/uploads/highlight_thumbnails \
    /app/uploads/thumbnails /app/uploads/edited /app/uploads/courts /app/uploads/ads

EXPOSE 5000

CMD ["node", "dist/index.cjs"]
