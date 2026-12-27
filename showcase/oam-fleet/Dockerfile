# Une seule image pour les cinq rôles : migrations, site, file, direct et tâches.

FROM dunglas/frankenphp:1.14-php8.5-trixie AS php
RUN install-php-extensions pdo_pgsql pcntl redis zip
WORKDIR /app

FROM php AS vendor
COPY --from=composer:2.10 /usr/bin/composer /usr/bin/composer
COPY composer.json composer.lock ./
COPY packages packages
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --prefer-dist
COPY . .
RUN composer dump-autoload --no-dev --classmap-authoritative

FROM node:24-trixie-slim AS assets
WORKDIR /app
RUN npm install --global pnpm@11.17.0
COPY package.json pnpm-lock.yaml .npmrc ./
RUN pnpm install --frozen-lockfile
COPY --from=vendor /app .
RUN pnpm build

FROM php
COPY docker/php.ini /usr/local/etc/php/conf.d/oam-fleet.ini
COPY docker/Caddyfile /etc/caddy/Caddyfile
COPY --from=vendor /app .
COPY --from=assets /app/public/build public/build
RUN mkdir -p storage/app/private storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs bootstrap/cache \
    && chown -R www-data:www-data storage bootstrap/cache /data /config
USER www-data
EXPOSE 8000
ENTRYPOINT ["/bin/sh", "/app/docker/start.sh"]
CMD ["frankenphp", "run", "--config", "/etc/caddy/Caddyfile"]
HEALTHCHECK NONE
