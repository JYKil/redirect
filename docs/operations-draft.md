# 운영 문서

## 요약

운영의 핵심은 서버 가용성을 확인하고, 차단되었거나 비정상적인 리다이렉트 시도를 탐지하며, 카카오톡 및 모바일 fallback 문제를 추적하는 것이다. 기본 로그에는 민감한 전체 URL을 남기지 않는다.

운영 기본값:

- 헬스체크 엔드포인트: `GET /health`
- 애플리케이션 로그: `redirect-server` systemd journal
- Nginx 로그: `/var/log/nginx/access.log`, `/var/log/nginx/error.log`
- 애플리케이션 로그 레벨: `LOG_LEVEL=info`

## 헬스체크

`GET /health`는 `200`과 작은 JSON 응답을 반환해야 한다.

```json
{"status":"ok"}
```

권장 로컬 확인 명령:

```sh
curl -fsS http://127.0.0.1:3001/health
curl -fsS https://go.example.com/health
BASE_URL=https://go.example.com ./scripts/smoke-test.sh
```

권장 모니터링:

- `/health`를 1분마다 확인한다.
- 연속 3회 실패하면 알림을 발생시킨다.
- TLS 인증서 만료가 14일 이내이면 알림을 발생시킨다.

## 애플리케이션 로그

각 `/r` 요청은 구조화된 로그 이벤트 하나를 남긴다.

권장 필드:

| 필드 | 예시 | 비고 |
| --- | --- | --- |
| `event` | `redirect_request` | 고정 이벤트 이름 |
| `requestId` | `8f2c...` | 요청별 고유 ID |
| `result` | `allowed` 또는 `blocked` | 검증 결과 |
| `reason` | `invalid_host` | 차단 요청에는 필수 |
| `hostname` | `www.amazon.com` | 전체 URL이 아닌 호스트만 기록 |
| `target` | `{"protocol":"https:","hostname":"www.amazon.com","pathnameLength":14}` | 전체 URL 대신 요약 정보만 기록 |
| `isKakaotalk` | `true` | User-Agent에서 파생 |
| `platform` | `ios`, `android`, `desktop`, `unknown` | User-Agent에서 파생 |
| `statusCode` | `200` | HTTP 상태 코드 |
| `durationMs` | `12` | 서버 처리 시간 |

차단 사유는 안정적인 값을 사용한다.

- `missing_url`
- `multiple_url_values`
- `url_too_long`
- `parse_failed`
- `invalid_protocol`
- `invalid_host`
- `credentials_not_allowed`
- `rate_limited`

## 운영 명령

서비스 상태 확인:

```sh
sudo systemctl status redirect-server
```

애플리케이션 로그 실시간 확인:

```sh
sudo journalctl -u redirect-server -f
```

최근 실패 로그 확인:

```sh
sudo journalctl -u redirect-server --since '1 hour ago' -p warning
```

최근 차단 로그 확인:

```sh
sudo journalctl -u redirect-server --since '1 hour ago' | grep '"result":"blocked"'
```

환경 변수 변경 후 재시작:

```sh
sudo systemctl restart redirect-server
```

Nginx 확인:

```sh
sudo nginx -t
sudo systemctl status nginx
```

Nginx 설정 변경, 인증서 발급, `502 Bad Gateway` 대응은 [nginx_setting.md](./nginx_setting.md)를 참고한다.

스모크 테스트:

```sh
BASE_URL=https://go.example.com ./scripts/smoke-test.sh
```

## 장애 대응

`/health`가 실패하는 경우:

1. `systemctl status redirect-server`를 확인한다.
2. `journalctl -u redirect-server --since '15 minutes ago'`로 최근 서비스 로그를 확인한다.
3. 앱이 `127.0.0.1:3001`에서 로컬 응답하는지 확인한다.
4. `nginx -t`로 Nginx 설정을 확인한다.
5. `BASE_URL=https://go.example.com ./scripts/smoke-test.sh`로 공개 경로를 확인한다.
6. 프로세스가 비정상 상태이면 앱 서비스를 재시작한다.

리다이렉트가 예상과 다르게 차단되는 경우:

1. 애플리케이션 로그에서 차단 `reason`을 확인한다.
2. `ALLOWED_HOSTS`가 의도한 정확 일치 호스트만 포함하는지 확인한다.
3. 알려진 정상 encoded Amazon URL로 테스트한다.
4. `./scripts/smoke-test.sh`로 정상/차단 기준을 함께 확인한다.
5. 환경 변수를 바꿨다면 서비스를 재시작한다.

카카오톡 또는 모바일 앱 실행이 실패하는 경우:

1. HTTPS URL이 일반 모바일 브라우저에서 열리는지 확인한다.
2. 수동 fallback 링크가 동작하는지 확인한다.
3. 로그의 `isKakaotalk`, `platform`, 대상 호스트를 비교한다.
4. 앱 설치 기기와 미설치 기기에서 모두 재테스트한다.
5. 웹 fallback이 성공하면 앱 딥링크 실패는 비치명 문제로 취급한다.

## 업데이트 절차

1. 새 애플리케이션 릴리스를 `/opt/redirect-server`에 복사한다.
2. 의존성이 바뀌었으면 `npm ci --omit=dev`를 실행한다.
3. 재시작 전 자동화 테스트를 실행한다.
4. `sudo systemctl restart redirect-server`로 재시작한다.
5. 로컬과 공개 `/health`를 확인한다.
6. `BASE_URL=https://go.example.com ./scripts/smoke-test.sh`를 실행한다.
7. 최소 5분 동안 로그를 관찰한다.

## 운영 완료 기준

- 헬스체크로 앱과 공개 엔드포인트 장애를 감지할 수 있다.
- 로그에서 허용, 차단, rate limit 트래픽을 구분할 수 있다.
- 앱 로그에 전체 대상 URL과 raw IP를 남기지 않아도 운영이 가능하다.
- 서비스 장애, 검증 실패, 모바일 fallback 실패에 대한 대응 흐름이 문서화되어 있다.
