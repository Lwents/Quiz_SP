# The deployment runner supplies the tested Linux release binary from server/.
FROM debian:trixie-slim
RUN apt-get update \
    && apt-get install -y --no-install-recommends ca-certificates curl \
    && rm -rf /var/lib/apt/lists/*
WORKDIR /app
COPY quiz-server /usr/local/bin/quiz-server
RUN chmod 755 /usr/local/bin/quiz-server && quiz-server --version
EXPOSE 8000
CMD ["quiz-server"]
