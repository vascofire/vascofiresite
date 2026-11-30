FROM node:22-alpine

WORKDIR /app
COPY package.json ./
COPY server.mjs ./
COPY lib ./lib
COPY public ./public

ENV NODE_ENV=production
ENV PORT=8787
ENV DATA_DIR=/data
VOLUME ["/data"]

EXPOSE 8787
USER node
CMD ["node", "server.mjs"]
