FROM node:20-slim
WORKDIR /app
ENV NODE_ENV=production PORT=7860
COPY package.json package-lock.json ./
RUN npm ci --omit=dev
COPY . .
EXPOSE 7860
CMD ["node", "server.js"]
