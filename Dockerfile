FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
# bcrypt may need a native build if a matching binary is unavailable.
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ ca-certificates && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci --omit=dev

FROM node:24-bookworm-slim
WORKDIR /app
ENV NODE_ENV=production PORT=8000
COPY --from=dependencies /app/node_modules ./node_modules
COPY package.json app.js ./
COPY models ./models
COPY views ./views
COPY public ./public
USER node
EXPOSE 8000
CMD ["node", "app.js"]
