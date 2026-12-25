FROM rust:1.99-slim-trixie AS build
WORKDIR /src

# Dependencies change rarely: build them against empty crates so Docker can reuse this layer.
COPY Cargo.toml Cargo.lock ./
COPY crates/domain/Cargo.toml crates/domain/
COPY crates/platform/Cargo.toml crates/platform/
COPY crates/server/Cargo.toml crates/server/
RUN for crate in domain platform server; do mkdir -p crates/$crate/src && touch crates/$crate/src/lib.rs; done \
    && echo 'fn main() {}' > crates/server/src/main.rs \
    && cargo build --release --locked --package quiz-server

COPY . .
RUN touch crates/*/src/*.rs && cargo build --release --locked --package quiz-server

FROM debian:trixie-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY --from=build /src/target/release/quiz-server /usr/local/bin/quiz-server
EXPOSE 8000
HEALTHCHECK --interval=15s --timeout=5s --start-period=30s CMD ["curl", "--fail", "--silent", "http://localhost:8000/health"]
CMD ["quiz-server"]
