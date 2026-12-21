FROM node:20-bookworm-slim

WORKDIR /app
ENV NODE_ENV=production
RUN apt-get update && apt-get install -y --no-install-recommends libgomp1 ca-certificates && rm -rf /var/lib/apt/lists/*

COPY package*.json ./
RUN npm ci --omit=dev
COPY scripts/install-story-model.cjs ./scripts/
ARG STORY_MODEL=4B
ENV STORY_MODEL=${STORY_MODEL}
RUN npm run story:model
COPY . .

EXPOSE 3000
CMD ["npm", "start"]
