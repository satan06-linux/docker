FROM node:20-alpine

WORKDIR /app
COPY package*.json ./
RUN npm ci --silent --omit=dev
COPY . .

EXPOSE 3001
CMD ["node", "index.js"]
