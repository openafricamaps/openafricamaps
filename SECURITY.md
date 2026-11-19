# Security Policy

## Reporting a Vulnerability
If you discover a security issue (API key bypass, path traversal, SQL injection, dependency vulnerability), please **do not open a public GitHub issue**.

Report it privately to the maintainers at `security@openafricamaps.org` with:
- A concise description of the issue and affected endpoint/file.
- Steps or a minimal proof-of-concept to reproduce.

We aim to acknowledge reports within 48 hours and publish fixes promptly.

## Hardening Checklist for Operators
- Always set `OAM_ADMIN_TOKEN`, strong `POSTGRES_PASSWORD`, and `OAM_API_KEYS` before exposing OpenAfricaMaps publicly.
- Use `OAM_PUBLIC_KEYS` + `OAM_KEY_ALLOWED_ORIGINS` for browser MapLibre keys so secrets cannot be abused off-domain or for expensive `/matrix`/`/optimize` routes.
- Set `OAM_METRICS_TOKEN` before scraping `/metrics` over public networks, or bind `/metrics` behind a firewall/Caddy internal rule.
- Set `OAM_PLAYGROUND_ENABLED=false` if you prefer disabling `/playground` in strict production environments.
