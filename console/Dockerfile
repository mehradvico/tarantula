# Tarantula console (Nuxt). Build context = the console folder:  docker build -t tarantula-console -f console/Dockerfile console
ARG NODE_IMAGE=public.ecr.aws/docker/library/node:24-alpine
FROM ${NODE_IMAGE} AS build
WORKDIR /app
COPY package.json package-lock.json ./
# `npm ci` fails on Linux because of an npm lock-file quirk with optional wasm packages; install resolves them.
RUN npm install --no-audit --no-fund
COPY . .
RUN NODE_OPTIONS="--max-old-space-size=1536" npx nuxt build

FROM ${NODE_IMAGE} AS runtime
WORKDIR /app
COPY --from=build /app/.output ./.output
RUN install -d -o node -g node -m 0700 /app/data
ENV NODE_ENV=production \
    HOST=0.0.0.0 \
    PORT=3000 \
    TZ=Asia/Tehran
USER node
EXPOSE 3000
CMD ["node", ".output/server/index.mjs"]
