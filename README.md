# Redirect Server

카카오톡에 원본 Amazon 링크 대신 중간 링크를 공유하고, 사용자가 클릭하면 Amazon 앱 실행을 시도한 뒤 실패 시 Amazon 웹 페이지로 이동시키는 경량 리다이렉트 서버입니다.

## 동작 흐름

```text
카카오톡 링크 클릭
  -> Nginx HTTPS endpoint
  -> Node.js 앱 http://127.0.0.1:3001
  -> /r?url=... 요청 검증
  -> JavaScript 포함 HTML 반환
  -> 모바일에서 Amazon 앱 실행 시도
  -> 실패 시 원본 Amazon 웹 URL로 fallback
```

HTML과 Nginx가 필요한 이유는 [html-and-nginx-explanation.md](./docs/html-and-nginx-explanation.md)에 쉽게 정리되어 있습니다.

## 요구사항

- Node.js 18 이상
- npm

운영 배포 시:

- Nginx
- systemd
- Certbot + Let's Encrypt

## 설치

```sh
npm install
```

## 실행

기본 포트는 `3001`입니다.

```sh
npm start
```

직접 포트를 지정하려면:

```sh
PORT=3001 npm start
```

## 엔드포인트

### `GET /health`

헬스체크 엔드포인트입니다.

```sh
curl http://127.0.0.1:3001/health
```

응답:

```json
{"status":"ok"}
```

### `GET /r?url=...`

검증된 Amazon HTTPS URL에 대해서만 리다이렉트 HTML을 반환합니다.

```sh
curl -i 'http://127.0.0.1:3001/r?url=https%3A%2F%2Fwww.amazon.com%2Fdp%2FB08R283HC3'
```

허용되지 않은 URL은 `400`을 반환합니다.

```sh
curl -i 'http://127.0.0.1:3001/r?url=https%3A%2F%2Fevil.example%2Fphishing'
```

## 환경 변수

| 이름 | 기본값 | 설명 |
| --- | --- | --- |
| `PORT` | `3001` | 내부 HTTP 서버 포트 |
| `BASE_URL` | 미설정 | 공개 HTTPS origin |
| `ALLOWED_HOSTS` | `amazon.com,www.amazon.com` | 허용할 정확 일치 host 목록 |
| `FALLBACK_DELAY_MS` | `1200` | 앱 실행 시도 후 웹 fallback 대기 시간 |
| `RATE_LIMIT_WINDOW_MS` | `60000` | rate limit 시간 창 |
| `RATE_LIMIT_MAX` | `120` | IP별 시간 창 내 최대 요청 수 |
| `LOG_LEVEL` | `info` | 로그 레벨 |

## 보안 정책

- `https:` URL만 허용합니다.
- `amazon.com`, `www.amazon.com`만 기본 허용합니다.
- `javascript:`, `data:`, `file:`, `intent:` 같은 위험한 scheme을 차단합니다.
- username/password가 들어간 URL을 차단합니다.
- 디코딩된 URL 길이를 `2048`자로 제한합니다.
- `/r` 요청에 rate limit을 적용합니다.
- 앱 로그에는 전체 대상 URL을 기본적으로 남기지 않습니다.

자세한 정책은 [docs/redirect-policy.md](./docs/redirect-policy.md)를 참고하세요.

## 테스트

```sh
npm test
```

테스트 범위:

- `/health` 정상 응답
- 정상 Amazon URL 허용
- 악성/비허용 URL 차단
- URL scheme, host suffix 우회, credentials, 길이 제한 검증
- `/r` rate limit 동작

실행 중인 서버에 대한 스모크 테스트:

```sh
BASE_URL=http://127.0.0.1:3001 ./scripts/smoke-test.sh
```

같은 동작을 npm script로도 실행할 수 있습니다.

```sh
BASE_URL=http://127.0.0.1:3001 npm run smoke
```

## 주요 파일

```text
server.js                 앱 실행 진입점
src/app.js                Express 앱과 라우트
src/config.js             환경 변수와 기본값
src/validation.js         대상 URL 검증
src/rateLimit.js          rate limit middleware
src/redirectPage.js       앱 실행 시도 및 fallback HTML
src/logging.js            민감 정보 제외 로그 유틸
test/                     자동화 테스트
docs/                     정책, 배포, 운영 문서
deploy/                   systemd, Nginx, 환경 변수 샘플
Dockerfile                컨테이너 이미지 정의
docker-compose.yml        컨테이너 실행 설정
Jenkinsfile               Jenkins 배포 파이프라인
scripts/smoke-test.sh     배포 후 스모크 테스트
```

## 배포

운영 환경에서는 Nginx가 외부 HTTPS 요청을 받고, 내부 Node.js 앱의 `127.0.0.1:3001`로 전달하는 구조를 사용합니다.

Node.js systemd 기반 배포 절차는 [docs/deployment-draft.md](./docs/deployment-draft.md)를 참고하세요.

Nginx 설치와 HTTPS 리버스 프록시 설정은 [docs/nginx_setting.md](./docs/nginx_setting.md)를 참고하세요.

운영 절차는 [docs/operations-draft.md](./docs/operations-draft.md)를 참고하세요.
