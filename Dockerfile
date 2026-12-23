# The portal and the family server in one container. See docs/self-hosting.md.
# The build runs on the builder's own processor: what it makes is the same for all of them.
FROM --platform=$BUILDPLATFORM node:26-slim AS build
WORKDIR /berek
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package*.json ./
RUN npm ci
COPY . .
ARG SITE_FILE=site.json
RUN node tools/build.ts --site "$SITE_FILE" --out dist && npm prune --omit=dev

FROM node:26-slim
WORKDIR /berek
COPY --from=build /berek/package.json ./
COPY --from=build /berek/node_modules node_modules
COPY --from=build /berek/server server
COPY --from=build /berek/contract contract
COPY --from=build /berek/dist dist
ENV SITE=/berek/dist DATABASE=/data/berek.sqlite
RUN mkdir /data && chown node /data
VOLUME /data
USER node
EXPOSE 8080
CMD ["node", "server/main.ts"]
