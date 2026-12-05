# SupplySphere frontend - React + Vite, built then served as static files
# with nginx (not `vite preview`, which is a single-threaded dev server
# whose SPA fallback returns index.html for ANY missing path, including
# /assets/*.js - so a stale index.html pointing at a superseded bundle
# hash loads HTML as a JS module, the browser refuses it, React never
# mounts, and the page stays blank white).
#
# Build args / env: VITE_API_URL is baked in at build time. VITE_GOOGLE_CLIENT_ID
# is read from client/.env at build time by Vite (see docs/GOOGLE_AUTH.md).
FROM node:20-alpine AS build
WORKDIR /app
ARG VITE_API_URL=https://ss.labthrust.com/api
ENV VITE_API_URL=$VITE_API_URL
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
RUN npm run build

FROM nginx:alpine
COPY --from=build /app/dist /usr/share/nginx/html
COPY nginx.conf /etc/nginx/conf.d/default.conf
EXPOSE 5173
CMD ["nginx", "-g", "daemon off;"]
