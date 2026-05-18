#!/usr/bin/env sh
set -eu

BASE_URL="${BASE_URL:-http://127.0.0.1:3002}"
VALID_TARGET="https://www.amazon.com/dp/B08R283HC3"
VALID_ENCODED="https%3A%2F%2Fwww.amazon.com%2Fdp%2FB08R283HC3"
INVALID_ENCODED="https%3A%2F%2Fevil.example%2Fphishing"

health_body="$(curl -fsS "$BASE_URL/health")"
if [ "$health_body" != '{"status":"ok"}' ]; then
  echo "health check failed: $health_body" >&2
  exit 1
fi

valid_response="$(curl -fsS -i "$BASE_URL/r?url=$VALID_ENCODED")"
printf '%s' "$valid_response" | grep -q "HTTP/1.1 200" || {
  echo "valid redirect did not return 200" >&2
  exit 1
}
printf '%s' "$valid_response" | grep -q "$VALID_TARGET" || {
  echo "valid redirect HTML did not contain target URL" >&2
  exit 1
}

invalid_status="$(curl -sS -o /dev/null -w '%{http_code}' "$BASE_URL/r?url=$INVALID_ENCODED")"
if [ "$invalid_status" != "400" ]; then
  echo "invalid redirect returned $invalid_status, expected 400" >&2
  exit 1
fi

echo "smoke test passed: $BASE_URL"
