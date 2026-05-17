# Operations Draft

## Summary

Operations focus on confirming availability, detecting blocked or abnormal redirect attempts, and troubleshooting KakaoTalk/mobile fallback issues without logging sensitive full URLs by default.

Operational defaults:

- Health endpoint: `GET /health`
- App logs: systemd journal for `redirect-server`
- Nginx logs: `/var/log/nginx/access.log` and `/var/log/nginx/error.log`
- App log level: `LOG_LEVEL=info`

## Health Checks

`GET /health` should return `200` with a small JSON response:

```json
{"status":"ok"}
```

Suggested local checks:

```sh
curl -fsS http://127.0.0.1:3000/health
curl -fsS https://go.example.com/health
```

Recommended monitoring:

- Check `/health` every 1 minute.
- Alert after 3 consecutive failures.
- Alert if TLS certificate is within 14 days of expiry.

## Application Logs

Each `/r` request should emit one structured log event.

Recommended fields:

| Field | Example | Notes |
| --- | --- | --- |
| `event` | `redirect_request` | Fixed event name |
| `request_id` | `01hx...` | Unique per request |
| `result` | `allowed` or `blocked` | Validation outcome |
| `reason` | `invalid_host` | Required for blocked requests |
| `target_host` | `www.amazon.com` | Host only, not full URL |
| `target_path_hash` | `sha256:...` | Optional troubleshooting hash |
| `is_kakaotalk` | `true` | Derived from User-Agent |
| `platform` | `ios`, `android`, `desktop`, `unknown` | Derived from User-Agent |
| `ip_hash` | `sha256:...` | Prefer hashed IP for app logs |
| `status_code` | `200` | HTTP status |
| `duration_ms` | `12` | Server processing time |

Blocked reasons should use stable values:

- `missing_url`
- `multiple_url_values`
- `url_too_long`
- `parse_failed`
- `invalid_protocol`
- `invalid_host`
- `credentials_not_allowed`
- `rate_limited`

## Routine Commands

Inspect service status:

```sh
sudo systemctl status redirect-server
```

Follow application logs:

```sh
sudo journalctl -u redirect-server -f
```

View recent failures:

```sh
sudo journalctl -u redirect-server --since '1 hour ago' -p warning
```

Reload after environment changes:

```sh
sudo systemctl restart redirect-server
```

Verify Nginx:

```sh
sudo nginx -t
sudo systemctl status nginx
```

## Incident Response

If `/health` fails:

1. Check `systemctl status redirect-server`.
2. Check recent service logs with `journalctl -u redirect-server --since '15 minutes ago'`.
3. Confirm the app responds locally on `127.0.0.1:3000`.
4. Confirm Nginx config with `nginx -t`.
5. Restart the app service if the process is unhealthy.

If redirects are blocked unexpectedly:

1. Check the blocked `reason` in application logs.
2. Confirm `ALLOWED_HOSTS` includes only intended exact hosts.
3. Test with a known valid encoded Amazon URL.
4. Restart the service after environment changes.

If KakaoTalk/mobile app opening fails:

1. Confirm the HTTPS URL works in a normal mobile browser.
2. Confirm the manual fallback link works.
3. Compare logs for `is_kakaotalk`, `platform`, and target host.
4. Retest on both app-installed and app-not-installed devices.
5. Treat app deep-link failure as non-critical if web fallback succeeds.

## Update Procedure

1. Copy the new application release into `/opt/redirect-server`.
2. Run `npm ci --omit=dev` if dependencies changed.
3. Run automated tests before restart.
4. Restart with `sudo systemctl restart redirect-server`.
5. Verify local and public `/health`.
6. Test one valid redirect and one blocked redirect.
7. Watch logs for at least 5 minutes.

## Operating Acceptance

- Health checks can detect app and public endpoint failures.
- Logs distinguish allowed, blocked, and rate-limited traffic.
- Full target URLs and raw IP addresses are not required in app logs.
- The documented response flow covers service failure, validation failure, and mobile fallback failure.
