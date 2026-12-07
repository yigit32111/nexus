# Development/CI image. Production requires reviewed immutable image digest and patched packages.
FROM node:22-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg && rm -rf /var/lib/apt/lists/*
WORKDIR /opt/nexus
COPY lib/providers/local-media-inspector.ts lib/providers/video-assets.ts ./lib/providers/
COPY scripts/local-safety-worker.mjs ./scripts/
COPY tests/local-media-inspector.integration.mjs ./tests/
USER 1000:1000
ENTRYPOINT ["node","--disable-warning=ExperimentalWarning","--experimental-strip-types","scripts/local-safety-worker.mjs"]
