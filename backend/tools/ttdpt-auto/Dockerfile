FROM rust:1-bookworm AS build
WORKDIR /build
COPY Cargo.toml Cargo.lock ./
COPY src ./src
COPY assets ./assets
RUN cargo build --locked --release

FROM debian:bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends \
        ca-certificates chromium fonts-liberation \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --create-home --uid 10001 ttdpt \
    && install -d -o ttdpt -g ttdpt /data/accounts
COPY --from=build /build/target/release/ttdpt-auto /usr/local/bin/ttdpt-auto
COPY quizsp.config.json /etc/ttdpt-auto/config.json
ENV TTDPT_AUTO_CONFIG=/etc/ttdpt-auto/config.json \
    TTDPT_DASHBOARD_HOST=0.0.0.0 \
    TTDPT_DASHBOARD_USER=quizsp \
    TTDPT_CHROME_NO_SANDBOX=1
USER ttdpt
EXPOSE 8766
ENTRYPOINT ["ttdpt-auto", "serve-quizsp"]
