FROM node:26-bookworm-slim
WORKDIR /app
COPY --chown=node:node server.mjs ./
ENV HOST=0.0.0.0 PORT=4392 NODE_ENV=production
USER node
EXPOSE 4392
CMD ["node","server.mjs"]
