FROM node:20-alpine AS build
WORKDIR /app

ARG VITE_API_BASE_URL=
ARG VITE_IDLE_LOCK_MINUTES=15
ARG VITE_JWT_REFRESH_BEFORE_SEC=120
ARG VITE_CLIPBOARD_CLEAR_MS=30000
ARG VITE_SUPPORT_EMAIL=
ARG VITE_SUPPORT_URL=

ENV VITE_API_BASE_URL=$VITE_API_BASE_URL
ENV VITE_IDLE_LOCK_MINUTES=$VITE_IDLE_LOCK_MINUTES
ENV VITE_JWT_REFRESH_BEFORE_SEC=$VITE_JWT_REFRESH_BEFORE_SEC
ENV VITE_CLIPBOARD_CLEAR_MS=$VITE_CLIPBOARD_CLEAR_MS
ENV VITE_SUPPORT_EMAIL=$VITE_SUPPORT_EMAIL
ENV VITE_SUPPORT_URL=$VITE_SUPPORT_URL

COPY package.json package-lock.json* ./
COPY apps/web/package.json apps/web/package.json
COPY packages/crypto/package.json packages/crypto/package.json
COPY packages/types/package.json packages/types/package.json
RUN npm install --workspace=@vault/web --workspace=@vault/crypto --workspace=@vault/types --include-workspace-root
COPY tsconfig.base.json ./
COPY packages ./packages
COPY apps/web ./apps/web
WORKDIR /app/apps/web
RUN npm run build

FROM nginx:1.27-alpine
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
