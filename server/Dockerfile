# SupplySphere backend - Express.js + MongoDB
FROM node:20-alpine
# Chromium for whatsapp-web.js (puppeteer bundled Chrome is glibc, fails on Alpine)
RUN apk add --no-cache chromium nss freetype harfbuzz ca-certificates ttf-freefont
ENV PUPPETEER_SKIP_DOWNLOAD=true
ENV PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium-browser
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm install --omit=dev
COPY . .
EXPOSE 5000
CMD ["node", "src/server.js"]
