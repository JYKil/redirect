# AGENTS.md

## Project Overview

This repository is a small CommonJS Node.js/Express redirect server.

Primary behavior:

- `GET /health` returns a JSON health response.
- `GET /r?url=...` validates an encoded Amazon HTTPS URL.
- Valid targets return an HTML page that attempts mobile app handoff and falls back to the original HTTPS URL.
- Invalid or unsafe targets return `400`.

The default internal port is `3001`. Production traffic is expected to enter through Nginx HTTPS and proxy to `http://127.0.0.1:3001`.

## Repository Layout

- `server.js`: application entry point.
- `src/app.js`: Express app and routes.
- `src/config.js`: environment parsing and defaults.
- `src/validation.js`: target URL validation.
- `src/redirectPage.js`: redirect HTML generation.
- `src/rateLimit.js`: in-memory rate limiting middleware.
- `src/logging.js`: privacy-conscious request logging.
- `test/`: Node test runner tests.
- `scripts/smoke-test.sh`: smoke test for a running server.
- `deploy/`: systemd, Nginx, and environment examples.
- `docs/`: deployment, operation, Nginx, and redirect policy docs.
- `Dockerfile`, `docker-compose.yml`, `Jenkinsfile`: container and CI deployment support.

## Development Commands

Install dependencies:

```sh
npm install
```

Run the app:

```sh
npm start
```

Run on the project default port explicitly:

```sh
PORT=3001 npm start
```

Run tests:

```sh
npm test
```

Run smoke tests against a running local server:

```sh
BASE_URL=http://127.0.0.1:3001 npm run smoke
```

Validate Docker Compose syntax:

```sh
docker compose config
```

## Coding Guidelines

- Keep the code CommonJS. Use `require` and `module.exports`.
- Keep runtime support compatible with Node.js 18 or newer.
- Prefer small, focused modules that match the current `src/` layout.
- Avoid adding dependencies unless they remove meaningful complexity.
- Keep comments sparse and useful.
- Preserve the current privacy posture: do not log full target URLs or raw sensitive query strings by default.
- Preserve strict URL validation. Do not relax host, protocol, credential, or length checks without updating tests and `docs/redirect-policy.md`.
- Use `3001` for default local and internal service examples unless a task explicitly changes the port.

## Security Expectations

The redirect endpoint must not become an open redirect.

Maintain these controls:

- Only `https:` target URLs are allowed.
- Hostnames must match the allowlist exactly.
- Suffix tricks such as `amazon.com.evil.example` must remain blocked.
- URLs with username or password must remain blocked.
- Dangerous schemes such as `javascript:`, `data:`, `file:`, and `intent:` must remain blocked.
- Decoded target URLs over the configured maximum length must remain blocked.
- `/r` must remain rate limited.

When changing redirect behavior, update both tests and `docs/redirect-policy.md`.

## Testing Expectations

Run `npm test` after code changes.

For changes that affect deployment, ports, environment variables, Docker, or Nginx examples, also run:

```sh
docker compose config
```

If a server is running, run:

```sh
BASE_URL=http://127.0.0.1:3001 ./scripts/smoke-test.sh
```

If Docker daemon is unavailable locally, state that clearly in the final response rather than implying Docker was verified.

## Documentation Expectations

Keep these documents in sync with behavior changes:

- `README.md`: user-facing setup, run, test, and deployment summary.
- `docs/redirect-policy.md`: validation and security policy.
- `docs/deployment-draft.md`: systemd deployment notes.
- `docs/nginx_setting.md`: Nginx install, proxy, TLS, and troubleshooting.
- `docs/operations-draft.md`: operational checks and incident response.
- `deploy/redirect-server.env.example`: environment defaults.
- `deploy/nginx-redirect-server.conf`: Nginx proxy target.

When changing the internal port, update all code, deploy files, tests/scripts, and docs together.

## Deployment Notes

There are two deployment-related paths in this repo:

- Docker/Jenkins support through `Dockerfile`, `docker-compose.yml`, and `Jenkinsfile`.
- systemd/Nginx operational examples under `deploy/` and `docs/`.

Nginx is not required for Jenkins to build and deploy the service, but it is required for the recommended public HTTPS domain setup.

The recommended public path is:

```text
user -> Nginx 80/443 -> http://127.0.0.1:3001 -> redirect-server
```

## Git Hygiene

- Do not revert user changes unless explicitly asked.
- Keep edits scoped to the requested task.
- Before committing, check `git status --short`.
- Use concise commit messages that describe the behavior or documentation change.
