# syntax=docker/dockerfile:1
# 巴公房子 · 中英文住客礼宾助手 (32) · 8832
FROM node:22-alpine
WORKDIR /app
# Only copy application code and static resources into the image.
RUN --mount=type=bind,source=.,target=/source,ro \
    cd /source && test -f server.mjs && cp ./*.mjs /app/ && \
    for item in lib public src assets samples package.json; do \
      if [ -e "$item" ]; then cp -R "$item" /app/; fi; \
    done && mkdir /app/data && cp data/kb.json /app/data/ && chown node:node /app/data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8832 DATA_DIR=/app/data ENTERPRISE_LOCK=1
USER node
EXPOSE 8832
CMD ["node", "server.mjs"]
