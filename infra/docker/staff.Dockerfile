FROM node:20-alpine AS base
WORKDIR /app
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
COPY pnpm-workspace.yaml package.json pnpm-lock.yaml tsconfig.base.json ./
COPY apps ./apps
COPY packages ./packages
RUN pnpm install --frozen-lockfile
RUN pnpm --filter @stayhub/staff build

FROM node:20-alpine
WORKDIR /app
ENV NODE_ENV=production HOSTNAME=0.0.0.0 PORT=3000
RUN corepack enable && corepack prepare pnpm@12.29.0 --activate
COPY --from=base /app /app
EXPOSE 3000
CMD ["pnpm", "--filter", "@stayhub/staff", "exec", "next", "start", "-H", "0.0.0.0", "-p", "3000"]
