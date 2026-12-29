# =====================================================================
#  ms-notification : service Node.js (NestJS) + MongoDB.
#  Construit depuis son propre dossier :  docker build -t rescueops/ms-notification services/ms-notification
# =====================================================================

# --- Étape 1 : compilation TypeScript ---
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

# --- Étape 2 : exécution (dépendances de production seules, utilisateur non root) ---
FROM node:22-alpine
ENV NODE_ENV=production SERVER_PORT=8088
WORKDIR /app
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --chown=node:node package.json ./
USER node
EXPOSE 8088
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=12 \
  CMD wget -qO- "http://localhost:${SERVER_PORT}/actuator/health" > /dev/null || exit 1
CMD ["node", "dist/main.js"]
