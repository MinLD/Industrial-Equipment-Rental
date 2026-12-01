# check=skip=InvalidDefaultArgInFrom
ARG KAFKA_IMAGE
FROM ${KAFKA_IMAGE}

USER root
RUN apk add --no-cache kcat \
    && mkdir -p /tmp/kraft-combined-logs \
    && chown appuser:appuser /tmp/kraft-combined-logs
USER appuser
