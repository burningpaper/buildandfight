# The game as it runs on the internet (see fly.toml). Only what .dockerignore lets through gets in here.
FROM node:24-slim AS base
WORKDIR /app
COPY package.json package-lock.json ./

FROM base AS build
RUN npm ci
COPY . .
RUN npm run build

FROM base
ENV NODE_ENV=production
# The server refuses to start like this without a passcode, so forgetting one can't leave the game standing open.
ENV ONLINE=1
RUN npm ci --omit=dev
COPY art art
COPY server server
COPY shared shared
COPY tools/online/start.sh start.sh
COPY --from=build /app/dist dist
CMD ["sh", "start.sh"]
