# syntax=docker/dockerfile:1

# ---- deps: install exactly what the lockfile pins ----
FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# ---- build: type-check (tsc -b) and bundle ----
FROM deps AS build
COPY . .
RUN npm run build

# ---- dev: Vite dev server with hot reload ----
FROM deps AS dev
WORKDIR /app
COPY --chown=node:node . .
# The bind mount in compose replaces /app, but the node_modules volume is
# initialised from this layer, so it must be writable by the node user.
RUN chown -R node:node /app
USER node
EXPOSE 5173
CMD ["npm", "run", "dev", "--", "--host", "0.0.0.0", "--port", "5173"]

# ---- runtime: static files only, no Node, no build tools ----
FROM nginxinc/nginx-unprivileged:1.31-alpine AS runtime
COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY nginx/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q --spider http://127.0.0.1:8080/healthz || exit 1
