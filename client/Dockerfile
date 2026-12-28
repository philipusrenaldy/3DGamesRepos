FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json ./
COPY packages/shared/package.json ./packages/shared/
COPY server/package.json ./server/
COPY client/package.json ./client/

RUN npm install

COPY packages/shared ./packages/shared
COPY client ./client

ARG VITE_SOCKET_URL=http://localhost:3001
ENV VITE_SOCKET_URL=$VITE_SOCKET_URL

RUN npm run build --workspace=@3dgames/client

FROM nginx:alpine
COPY client/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/client/dist /usr/share/nginx/html
EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
