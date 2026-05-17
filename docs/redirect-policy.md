# Redirect Policy

## Summary

This server receives shared KakaoTalk links in the form `/r?url=...`, validates that the target is an allowed Amazon HTTPS URL, and returns a short HTML page that attempts app/web navigation with a safe fallback.

Default runtime decisions for MVP:

- Runtime: Node.js + Express
- Redirect endpoint: `GET /r?url=<encoded-url>`
- Health endpoint: `GET /health`
- Internal port: `3000`
- Public base URL: configured by `BASE_URL`
- Allowed hosts: configured by `ALLOWED_HOSTS`, defaulting to `amazon.com,www.amazon.com`
- Fallback delay: `1200ms`

## Allowed Targets

Only absolute HTTPS URLs are allowed.

Allowed default hosts:

- `amazon.com`
- `www.amazon.com`

Host matching must be exact after URL parsing and hostname normalization. Subdomain suffix tricks must not pass validation.

Examples:

| URL | Result | Reason |
| --- | --- | --- |
| `https://www.amazon.com/dp/B08R283HC3` | allow | exact allowed host and HTTPS |
| `https://amazon.com/dp/B08R283HC3` | allow | exact allowed host and HTTPS |
| `http://www.amazon.com/dp/B08R283HC3` | block | not HTTPS |
| `https://www.amazon.com.evil.example/dp/B08R283HC3` | block | host is not exactly allowed |
| `https://evil.example/phishing` | block | host is not allowed |
| `javascript:alert(1)` | block | dangerous scheme |

## Request Handling

`GET /r` must require one query parameter:

```text
url=https%3A%2F%2Fwww.amazon.com%2Fdp%2FB08R283HC3
```

Validation order:

1. Require `url` to exist and be a single value.
2. Reject values longer than `2048` characters after decoding.
3. Parse with the platform URL parser.
4. Require protocol `https:`.
5. Require hostname to exactly match `ALLOWED_HOSTS`.
6. Reject URLs with credentials in the authority section.

Invalid requests should return `400` with a generic error page. The response must not include stack traces, raw validation internals, or server paths.

## Redirect Behavior

The `/r` response is an HTML page, not a direct HTTP 302, because the client page needs to attempt mobile app navigation and provide fallback behavior.

Required HTML behavior:

- Include JavaScript that starts navigation immediately after page load.
- On iOS and Android, try an Amazon app/deep-link candidate first when available.
- After `1200ms`, navigate to the original validated HTTPS URL.
- On desktop browsers, navigate directly to the original validated HTTPS URL.
- Include a visible manual link for JavaScript-disabled browsers.
- Escape all dynamic values inserted into HTML or JavaScript.

App deep-link behavior is best-effort. The web fallback is the reliable path and must always remain available.

## User-Agent Policy

User-Agent detection is used only to choose redirect strategy, not for access control.

MVP detection:

- Android: User-Agent contains `Android`
- iOS: User-Agent contains `iPhone`, `iPad`, or `iPod`
- KakaoTalk in-app browser: User-Agent contains `KAKAOTALK`
- Desktop/unknown: use web fallback only

KakaoTalk detection should be logged for troubleshooting, but non-Kakao browsers must still work.

## Security Requirements

The server must not become an open redirect.

Required controls:

- Allow only `https:` target URLs.
- Allow only exact configured hostnames.
- Block dangerous schemes such as `javascript:`, `data:`, `file:`, `intent:`, `blob:`, and `vbscript:`.
- Reject targets with username or password fields.
- Limit decoded URL length to `2048` characters.
- Apply rate limiting to `/r`.
- Do not log full query strings by default.
- Return generic public error messages.

## Configuration Contract

Environment variables shared by implementation, deployment, and operations:

| Name | Default | Purpose |
| --- | --- | --- |
| `PORT` | `3000` | Internal HTTP listener port |
| `BASE_URL` | unset | Public HTTPS origin, for generated links or diagnostics |
| `ALLOWED_HOSTS` | `amazon.com,www.amazon.com` | Comma-separated exact host allowlist |
| `FALLBACK_DELAY_MS` | `1200` | App attempt fallback delay |
| `RATE_LIMIT_WINDOW_MS` | `60000` | Rate-limit window |
| `RATE_LIMIT_MAX` | `120` | Max requests per IP per window |
| `LOG_LEVEL` | `info` | Application log level |

## Acceptance Criteria

- `/health` returns a successful health response.
- Valid Amazon HTTPS URLs return the redirect HTML.
- Invalid, unsafe, or non-allowlisted URLs return `400`.
- The HTML contains immediate navigation, timed fallback, and a manual link.
- KakaoTalk, OS family, validation result, and target host are observable in logs without exposing full sensitive URLs by default.
