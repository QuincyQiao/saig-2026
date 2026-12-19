# syntax=docker/dockerfile:1
# 无障碍咖啡厅 · 智慧排班与薪酬系统 (34) · 8834
FROM node:22-alpine
WORKDIR /app
# Only copy application code and static resources into the image.
RUN --mount=type=bind,source=.,target=/source,ro \
    cd /source && test -f server.mjs && cp ./*.mjs /app/ && \
    for item in lib public src assets samples package.json; do \
      if [ -e "$item" ]; then cp -R "$item" /app/; fi; \
    done && mkdir /app/data && chown node:node /app/data
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8834 DATA_DIR=/app/data ENTERPRISE_LOCK=1
USER node
EXPOSE 8834
CMD ["node", "server.mjs"]
