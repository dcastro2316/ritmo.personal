FROM node:24-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production
RUN install -d -m 0700 -o node -g node /data && \
    touch /data/.ritmo-volume && chown node:node /data/.ritmo-volume

COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund
COPY --chown=node:node app ./app
COPY --chown=node:node server ./server
COPY --chown=node:node scripts ./scripts

USER node
EXPOSE 3000
CMD ["node", "server/index.js"]
