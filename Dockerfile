# syntax=docker/dockerfile:1.7

FROM debian:trixie-slim AS build

ARG TARGETARCH

RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl git libc6-dev clang lld \
    && rm -rf /var/lib/apt/lists/*

# Blood 0.0.28 official release checksums from its SHA256SUMS.txt.
RUN set -eu; \
    case "$TARGETARCH" in \
      amd64) blood_asset='blood-0.0.28-linux-x86_64.tar.gz'; blood_sha='6722f48ec0407017595c0539682077132385607710f1657e3766884a6483365b' ;; \
      arm64) blood_asset='blood-0.0.28-linux-arm64.tar.gz'; blood_sha='657610f36a2c0b04148a651f2f1308f58ef304e11f2991a4b7e0ad2207db1bce' ;; \
      *) echo "Unsupported Docker architecture: $TARGETARCH" >&2; exit 1 ;; \
    esac; \
    curl --fail --silent --show-error --location \
      "https://github.com/anomalyco/blood/releases/download/v0.0.28/$blood_asset" \
      --output /tmp/blood.tar.gz; \
    echo "$blood_sha  /tmp/blood.tar.gz" | sha256sum --check --status; \
    mkdir -p /opt/blood; \
    tar --extract --gzip --file /tmp/blood.tar.gz --directory /opt/blood; \
    blood_bin="$(find /opt/blood -type f -name blood -perm /111 -print -quit)"; \
    test -n "$blood_bin"; \
    ln -s "$blood_bin" /usr/local/bin/blood

WORKDIR /src
COPY . .

RUN --mount=type=cache,target=/root/.cache/blood,sharing=locked \
    set -eu; \
    blood build -o lifelake; \
    blood build lifelake.admin.main -o lifelake-admin; \
    mkdir -p /out/admin; \
    cp lifelake lifelake-admin /out/; \
    cp -R admin/fonts admin/logos admin/index.html admin/app.js admin/style.css /out/admin/; \
    for dir in connectors/*/; do \
      name="$(basename "$dir")"; \
      mkdir -p "/out/$dir"; \
      (cd "$dir" && blood build -o "$name" && cp "$name" "$name.tools.json" connector.json "/out/$dir"); \
    done

FROM debian:trixie-slim AS runtime

COPY --from=build /etc/ssl/certs/ca-certificates.crt /etc/ssl/certs/
RUN mkdir -p /data && chown 10001:10001 /data
WORKDIR /app
COPY --from=build /out/ /app/

ENV LIFELAKE_CONFIG=/data/lifelake.json \
    LIFELAKE_LISTEN=0.0.0.0 \
    LIFELAKE_ORIGIN=http://127.0.0.1:7463

VOLUME ["/data"]
EXPOSE 7463
USER 10001:10001
ENTRYPOINT ["/app/lifelake-admin"]
