FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
RUN mkdir -p observability/execution-traces && chown -R node:node observability/execution-traces
USER node
EXPOSE 3000
CMD ["node", "src/main.ts", "serve"]
