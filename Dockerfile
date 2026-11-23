FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends libreoffice-impress poppler-utils fonts-noto-cjk fonts-crosextra-carlito && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY tsconfig.json ./
COPY src ./src
COPY scripts/office.ps1 ./scripts/office.ps1
COPY scripts/build.mjs ./scripts/build.mjs
COPY docs/themes ./docs/themes
RUN npm run build && npm prune --omit=dev
ENV MCP_TRANSPORT=http HOST=0.0.0.0 PORT=3100 PPT_INPUT_DIR=/data/input PPT_ARTIFACT_DIR=/data/output PPT_FONT_VERSION=noto-cjk-bookworm
RUN mkdir -p /data/input /data/output && chown -R node:node /data /app
USER node
EXPOSE 3100
CMD ["node", "build/index.js"]
