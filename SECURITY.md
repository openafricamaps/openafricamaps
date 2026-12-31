# Security Policy

## Reporting a Vulnerability
If you discover a security issue (API key bypass, path traversal, SQL injection, dependency vulnerability), please **do not open a public GitHub issue**.

Report it privately using [GitHub Private Vulnerability Reporting](https://github.com/openafricamaps/openafricamaps/security/advisories/new) with:
- A concise description of the issue and affected endpoint/file.
- Steps or a minimal proof-of-concept to reproduce.

We aim to acknowledge reports within 48 hours and publish fixes promptly.

## Hardening Checklist for Operators
- Always set strong `OAM_ADMIN_TOKEN` (minimum 32 characters in production), `POSTGRES_PASSWORD`, `REDIS_PASSWORD`, `OAM_METRICS_TOKEN`, and `OAM_API_KEYS` (or database keys) before exposing OpenAfricaMaps publicly.
- Set `OAM_PUBLIC_URL` explicitly in production so generated style, tile, and offline pack URLs never rely on incoming `Host` headers.
- In production (`NODE_ENV=production`), the API fails closed if no API keys are configured (set `OAM_AUTH_MODE=open` only if you intentionally run an open public instance).
- Create `PUBLIC` keys with `allowedOrigins` through the admin API (`POST /v1/admin/console/keys`) for browser MapLibre maps, never a key from `OAM_API_KEYS`, so secrets cannot be abused off-domain or for expensive `/matrix`/`/optimize` routes. A secret key sent in a header is never written in the tile URLs of a style; one sent as `?key=` is.
- Keep Swagger UI disabled in production (`OAM_SWAGGER_ENABLED` unset) and keep `ADMIN_CORS_ORIGIN` empty: the administration pages of the API (`/admin`) do not need it. Set it only for an admin UI of your own, on another address.
- The administration pages are served to anyone who opens `/admin`, but show and change nothing without `OAM_ADMIN_TOKEN`. Set `OAM_ADMIN_UI=false` to close them.
- Set `OAM_METRICS_TOKEN` (`Authorization: Bearer <token>`) and keep `/metrics` restricted to private networks in `docker/Caddyfile`.
- When connecting to a managed/remote PostgreSQL server over TLS (`DATABASE_SSL=true`), server certificate verification (`rejectUnauthorized: true`) is enforced by default; supply `DATABASE_SSL_CA` if using a private CA.
