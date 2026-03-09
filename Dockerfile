FROM oven/bun:latest AS base 

WORKDIR /app

# install deps into temp directory
FROM base AS install
RUN mkdir -p /temp/dev
COPY package.json bun.lockb /temp/dev/
RUN cd /temp/dev && bun install --frozen-lockfile

# install with --production 
RUN mkdir -p /temp/prod
COPY package.json bun.lockb /temp/prod/
RUN cd /temp/prod && bun install --production --frozen-lockfile --production

# copy node_modules from temp directory
FROM base as prerelease
COPY --from=install /temp/dev/node_modules node_modules
COPY . .

# copy production dependencies into final image
FROM base AS release
COPY --from=install /temp/prod/node_modules node_modules
COPY --from=prerelease /app .

# Install ffmpeg
RUN apt-get update && apt-get install -y \
    lame \
    ffmpeg \
    procps \
    && rm -rf /var/lib/apt/lists/*



# COPY package.json .
# COPY bun.lockb .
# # COPY bunfig.toml .

# # Install ffmpeg
# RUN apt-get update && apt-get install -y \
#     lame \
#     ffmpeg \
#     && rm -rf /var/lib/apt/lists/*

# ARG NPM_TOKEN
# ENV NPM_TOKEN=${NPM_TOKEN}

# RUN bun install --production

# COPY src src
# COPY lib lib
# COPY tsconfig.json .

# ENV NODE_ENV production
# ENV PORT 80
USER root
EXPOSE 3000/tcp
EXPOSE 80
CMD ["bun", "src/index.ts"]


