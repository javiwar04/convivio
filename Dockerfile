# Imagen de producción: docker build -t convivio . && docker run -p 3100:3100 --env-file .env convivio
FROM node:22-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=optional --ignore-scripts
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=3100
COPY --from=build /app ./
EXPOSE 3100
# Aplica la estructura de la base de datos y arranca el servidor
CMD ["sh", "-c", "npx tsx scripts/migrate.ts && npx next start -H 0.0.0.0 -p ${PORT}"]
