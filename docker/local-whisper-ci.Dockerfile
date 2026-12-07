# CI-only build. Both stages use identical glibc and C++ runtime distributions.
FROM python:3.12-slim-bookworm AS build
RUN apt-get update && apt-get install -y --no-install-recommends build-essential cmake && rm -rf /var/lib/apt/lists/*
COPY source/ /src/
RUN cmake -S /src -B /build -DBUILD_SHARED_LIBS=OFF -DWHISPER_BUILD_TESTS=OFF -DWHISPER_BUILD_EXAMPLES=ON -DGGML_NATIVE=OFF -DGGML_OPENMP=OFF && cmake --build /build --target whisper-cli -j 2
FROM python:3.12-slim-bookworm
RUN apt-get update && apt-get install -y --no-install-recommends libstdc++6 libgomp1 && rm -rf /var/lib/apt/lists/*
COPY --from=build /build/bin/whisper-cli /opt/nexus/bin/whisper-cli
RUN /opt/nexus/bin/whisper-cli --help >/dev/null 2>&1
USER 1000:1000
