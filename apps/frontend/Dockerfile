# Multi-stage production Dockerfile for Discipline OS Frontend PWA (Monorepo)
# Build context: repository root (.)
# Only the PUBLIC Clerk publishable key is passed at build time.
# NEVER pass CLERK_SECRET_KEY or DATABASE_URL into this Dockerfile.
FROM node:22-alpine AS builder
WORKDIR /app

ARG VITE_CLERK_PUBLISHABLE_KEY=""
ARG VITE_API_BASE_URL="/api/v1"
ENV VITE_CLERK_PUBLISHABLE_KEY=${VITE_CLERK_PUBLISHABLE_KEY}
ENV VITE_API_BASE_URL=${VITE_API_BASE_URL}

COPY package.json package-lock.json ./
COPY packages/shared/package.json ./packages/shared/
COPY apps/frontend/package.json ./apps/frontend/
RUN npm ci --workspace=@discipline-os/shared --workspace=@discipline-os/frontend --include-workspace-root

COPY packages/shared/tsconfig.json ./packages/shared/
COPY packages/shared/src ./packages/shared/src
RUN npm run build --workspace=@discipline-os/shared

COPY apps/frontend/index.html ./apps/frontend/
COPY apps/frontend/tsconfig.json apps/frontend/tsconfig.app.json apps/frontend/tsconfig.node.json ./apps/frontend/
COPY apps/frontend/vite.config.ts ./apps/frontend/
COPY apps/frontend/public ./apps/frontend/public
COPY apps/frontend/src ./apps/frontend/src
RUN npm run build --workspace=@discipline-os/frontend

FROM nginx:1.27-alpine AS runner
RUN addgroup -S dosweb && adduser -S dosweb -G dosweb

COPY deploy/nginx/frontend-spa.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/frontend/dist /usr/share/nginx/html

RUN chown -R dosweb:dosweb /usr/share/nginx/html /var/cache/nginx /var/log/nginx \
  && touch /var/run/nginx.pid && chown dosweb:dosweb /var/run/nginx.pid

USER dosweb
EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --retries=3 \
  CMD wget -qO- http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
