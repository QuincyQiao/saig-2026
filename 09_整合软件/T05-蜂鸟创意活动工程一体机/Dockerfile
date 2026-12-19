# syntax=docker/dockerfile:1
# 蜂鸟创意 · 活动工程四步一体机 (fengniao-t05) · 8826
FROM node:22-alpine
LABEL org.opencontainers.image.title="fengniao-t05"
WORKDIR /app
# Only copy application code and static resources into the image.
RUN --mount=type=bind,source=.,target=/source,ro \
    cd /source && test -f server.mjs && cp ./*.mjs /app/ && \
    for item in lib public src assets samples package.json Dockerfile docker-compose.yml .env.example start-enterprise.sh; do \
      if [ -e "$item" ]; then cp -R "$item" /app/; fi; \
    done && mkdir /app/data && chown node:node /app/data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8826 DATA_DIR=/app/data ENTERPRISE_LOCK=1
USER node
EXPOSE 8826
CMD ["node", "server.mjs"]
