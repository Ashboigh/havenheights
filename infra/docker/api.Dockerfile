FROM node:20-alpine AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @stayhub/db prisma:generate
RUN pnpm --filter @stayhub/api build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
COPY --from=base /app /app
EXPOSE 3001
CMD ["pnpm", "--filter", "@stayhub/api", "start"]
