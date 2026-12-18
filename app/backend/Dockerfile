# ---------- stage 1: install production deps only ----------
FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

# ---------- stage 2: small runtime image ----------
FROM node:20-alpine
ENV NODE_ENV=production PORT=5000
WORKDIR /app
# upgrade OS packages so Trivy finds as few fixed CVEs as possible
RUN apk upgrade --no-cache && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack /opt/yarn-* /usr/local/bin/yarn /usr/local/bin/yarnpkg
COPY --from=deps /app/node_modules ./node_modules
COPY package.json ./
COPY src ./src
# run as the built-in unprivileged "node" user, never root
USER node
EXPOSE 5000
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://localhost:5000/api/health/live || exit 1
CMD ["node", "src/server.js"]
