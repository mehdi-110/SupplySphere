# SupplySphere frontend - React + Vite, built then served with vite preview
# VITE_API_URL is baked in at build time, so it is passed as a build arg.
FROM node:20-alpine
WORKDIR /app
ARG VITE_API_URL=https://ss.labthrust.com/api
ENV VITE_API_URL=$VITE_API_URL
COPY package.json package-lock.json* ./
RUN npm install
COPY . .
RUN npm run build
EXPOSE 5173
CMD ["npm", "run", "preview", "--", "--host", "0.0.0.0", "--port", "5173"]
