FROM node:22-alpine
WORKDIR /app
COPY package*.json ./
COPY worker/package.json worker/package.json
RUN npm install
COPY worker ./worker
WORKDIR /app/worker
USER node
CMD ["npm","run","dev"]
