# syntax=docker/dockerfile:1
# 市集开店助手 (30) · 8830
FROM node:22-alpine
WORKDIR /app
# Only copy application code and static resources into the image.
RUN --mount=type=bind,source=.,target=/source,ro \
    cd /source && test -f server.mjs && cp ./*.mjs /app/ && \
    for item in lib public src assets samples package.json; do \
      if [ -e "$item" ]; then cp -R "$item" /app/; fi; \
    done && mkdir /app/data && chown node:node /app/data
COPY data/shops.json /app/data/shops.json
ENV NODE_ENV=production HOST=0.0.0.0 PORT=8830 DATA_DIR=/app/data ENTERPRISE_LOCK=1
USER node
EXPOSE 8830
CMD ["node", "server.mjs"]
