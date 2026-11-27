FROM node:22-alpine

WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=3000
ENV DATA_DIR=/app/data

COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force

COPY dist ./dist
COPY server ./server
COPY workers ./workers
COPY shared ./shared
COPY src ./src
COPY README.md LICENSE THIRD_PARTY_NOTICES.md SECURITY.md ./

RUN mkdir -p /app/data
VOLUME ["/app/data"]
EXPOSE 3000

CMD ["node", "server/index.js"]
