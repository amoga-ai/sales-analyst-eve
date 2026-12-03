# Dockerfile: Builds the Eve agent on Node with Python 3 and pandas, so the approved Python scripts can run.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends python3 python3-pandas && rm -rf /var/lib/apt/lists/*
WORKDIR /app
RUN corepack enable
COPY . .
RUN pnpm install --frozen-lockfile
RUN pnpm build
ENV PYTHON_BIN=python3
EXPOSE 3000
CMD ["pnpm", "exec", "eve", "start", "--host", "0.0.0.0"] 