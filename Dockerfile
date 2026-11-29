# Optional: deploy on Render / Railway / Fly.io. Not needed for local use.
FROM php:8.5-cli
WORKDIR /app
COPY . .
RUN php db/seed.php
ENV PORT=8080
EXPOSE 8080
CMD ["sh", "-c", "php -S 0.0.0.0:${PORT} -t public"]
