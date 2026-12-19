# pingan-t01 · 8901
FROM node:22-alpine
WORKDIR /app
COPY server.mjs package.json suite.json Dockerfile docker-compose.yml .env.example start-enterprise.sh ./
COPY lib/ ./lib/
COPY public/ ./public/
COPY data/seed.json ./data/seed.json
RUN mkdir /app/runtime && chown node:node /app/runtime
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8901 DATA_DIR=/app/runtime ENTERPRISE_LOCK=1
USER node
EXPOSE 8901
CMD ["node", "--title=pingan-t01", "server.mjs"]
