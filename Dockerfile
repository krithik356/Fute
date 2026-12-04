# One image runs the whole app: Express serves the API and the built React UI.
# Build:  docker build -t project-change-desk .
# Run:    docker run -p 4000:4000 --env-file server/.env project-change-desk

# ---- Stage 1: build the React app ----
FROM node:22-slim AS client
WORKDIR /app/client
COPY client/package.json client/package-lock.json ./
RUN npm ci
COPY client/ ./
RUN npm run build

# ---- Stage 2: the runtime image (production dependencies only) ----
FROM node:22-slim
ENV NODE_ENV=production
WORKDIR /app
COPY server/package.json server/package-lock.json server/
RUN cd server && npm ci --omit=dev
COPY server/src server/src
COPY sample-data sample-data
COPY --from=client /app/client/dist client/dist

WORKDIR /app/server
USER node
EXPOSE 4000
# Secrets (MONGODB_URI, JWT_SECRET, OPENAI_API_KEY ...) are injected at runtime, never baked in.
CMD ["node", "src/index.js"]
