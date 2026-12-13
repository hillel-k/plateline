# Builds the app and serves it, with a small account + storage API, from one Node process.
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages ./packages
RUN npm ci
ARG GIT_SHA=local
ENV GIT_SHA=$GIT_SHA
RUN npm run build -w @plateline/web

FROM node:22-alpine
WORKDIR /app
COPY server/server.mjs ./server.mjs
COPY --from=build /app/packages/web/dist ./public
ENV PORT=80 DATA_DIR=/data PUBLIC_DIR=/app/public
VOLUME /data
EXPOSE 80
CMD ["node", "server.mjs"]
