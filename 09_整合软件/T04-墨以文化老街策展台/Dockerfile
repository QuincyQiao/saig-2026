# moyi-t04 · 8904
FROM node:22-alpine
WORKDIR /app
COPY server.mjs suite.json package.json Dockerfile docker-compose.yml .env.example start-enterprise.sh ./
COPY lib/ ./lib/
COPY public/ ./public/
COPY samples/ ./samples/
COPY data/buildings.json ./data/buildings.json
RUN mkdir -p /app/runtime && chown node:node /app/runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8904 DATA_DIR=/app/runtime ENTERPRISE_LOCK=1
USER node
EXPOSE 8904
CMD ["node", "server.mjs"]
