FROM node:20-alpine AS builder

WORKDIR /app

# Install deps
COPY package*.json ./
RUN npm install --legacy-peer-deps

# Copy source
COPY . .

# Build args
ARG VITE_API_URL=""
ENV VITE_API_URL=$VITE_API_URL

# Build — ignore non-fatal warnings
RUN npm run build 2>&1 || (cat /tmp/vite-error.log 2>/dev/null; exit 1)

FROM nginx:alpine
COPY --from=builder /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
