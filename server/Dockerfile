# Server Dockerfile - Stage 1: Build
FROM node:18-alpine AS build

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install all dependencies (including devDependencies for tsc)
RUN npm install

# Copy source code
COPY . .

# Build TypeScript
RUN npm run build

# Stage 2: Production
FROM node:18-alpine

WORKDIR /app

# Copy package files
COPY package*.json ./

# Install ONLY production dependencies
RUN npm install --omit=dev

# Copy build output from stage 1
COPY --from=build /app/dist ./dist

# Copy .env example if needed (not strictly necessary with docker-compose env vars)
# COPY .env.example .env

# Expose backend port
EXPOSE 5000

# Start server
CMD ["node", "dist/app.js"]
