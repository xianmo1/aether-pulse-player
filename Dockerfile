FROM node:22-alpine

WORKDIR /app

# Server uses Node.js built-in modules only (zero external runtime npm dependencies)
COPY package.json ./
COPY server ./server
COPY public ./public

RUN mkdir -p /app/data/sessions && chown -R node:node /app

USER node

ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3920
ENV AETHER_MULTI_USER=true
ENV AETHER_DATA_DIR=/app/data

EXPOSE 3920

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:' + (process.env.PORT || 3920) + '/api/health').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "server/index.mjs"]
