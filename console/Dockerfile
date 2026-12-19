FROM node:24.15-bookworm-slim AS sdk
WORKDIR /work
COPY sdk/web/package*.json ./sdk/web/
RUN npm ci --prefix sdk/web
COPY sdk/web/build.mjs ./sdk/web/
COPY sdk/web/src ./sdk/web/src
RUN npm run --prefix sdk/web build

FROM node:24.15-bookworm-slim AS build
WORKDIR /work
COPY console ./console
RUN npm ci --prefix console
COPY --from=sdk /work/console/public/sdk ./console/public/sdk
RUN npm run --prefix console build

FROM node:24.15-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production NITRO_HOST=0.0.0.0 NITRO_PORT=3000
RUN install -d -o node -g node -m 0700 /app/data
COPY --from=build --chown=node:node /work/console/.output ./
USER node
EXPOSE 3000
CMD ["node", "server/index.mjs"]
