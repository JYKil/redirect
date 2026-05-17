# 리다이렉트 정책

## 요약

이 서버는 카카오톡에 공유된 `/r?url=...` 링크를 받아 대상 URL이 허용된 아마존 HTTPS URL인지 검증한 뒤, 앱 실행을 시도하고 실패하면 웹 페이지로 이동하는 짧은 HTML을 반환한다.

MVP 기본값:

- 런타임: Node.js + Express
- 리다이렉트 엔드포인트: `GET /r?url=<encoded-url>`
- 헬스체크 엔드포인트: `GET /health`
- 내부 포트: `3002`
- 공개 기준 URL: `BASE_URL`로 설정
- 허용 호스트: `ALLOWED_HOSTS`로 설정하며 기본값은 `amazon.com,www.amazon.com`
- fallback 대기 시간: `1200ms`

## 허용 대상

절대 경로 HTTPS URL만 허용한다.

기본 허용 호스트:

- `amazon.com`
- `www.amazon.com`

호스트 검사는 URL 파서로 파싱하고 hostname을 정규화한 뒤 정확히 일치하는 방식으로 수행한다. 접미사 기반 우회는 허용하지 않는다.

예시:

| URL | 결과 | 이유 |
| --- | --- | --- |
| `https://www.amazon.com/dp/B08R283HC3` | 허용 | 허용 호스트와 HTTPS 조건 충족 |
| `https://amazon.com/dp/B08R283HC3` | 허용 | 허용 호스트와 HTTPS 조건 충족 |
| `http://www.amazon.com/dp/B08R283HC3` | 차단 | HTTPS가 아님 |
| `https://www.amazon.com.evil.example/dp/B08R283HC3` | 차단 | 호스트가 정확히 일치하지 않음 |
| `https://evil.example/phishing` | 차단 | 허용되지 않은 호스트 |
| `javascript:alert(1)` | 차단 | 위험한 scheme |

## 요청 처리

`GET /r`은 다음 쿼리 파라미터 하나를 요구한다.

```text
url=https%3A%2F%2Fwww.amazon.com%2Fdp%2FB08R283HC3
```

검증 순서:

1. `url`이 존재하고 단일 값인지 확인한다.
2. 디코딩 후 길이가 `2048`자를 넘으면 거부한다.
3. 플랫폼 URL 파서로 파싱한다.
4. 프로토콜이 `https:`인지 확인한다.
5. hostname이 `ALLOWED_HOSTS`에 정확히 포함되는지 확인한다.
6. authority 영역에 username 또는 password가 있으면 거부한다.

잘못된 요청은 `400`과 일반 에러 페이지로 응답한다. 응답에는 stack trace, 내부 검증 세부사항, 서버 경로를 포함하지 않는다.

## 리다이렉트 동작

`/r`은 HTTP 302가 아니라 HTML 페이지를 반환한다. 클라이언트 페이지가 모바일 앱 실행을 시도하고 fallback을 제공해야 하기 때문이다.

필수 HTML 동작:

- 페이지 로드 직후 JavaScript로 이동을 시작한다.
- iOS와 Android에서는 가능한 경우 아마존 앱 또는 딥링크 후보를 먼저 시도한다.
- `1200ms` 후 검증된 원본 HTTPS URL로 이동한다.
- 데스크톱 브라우저에서는 검증된 원본 HTTPS URL로 바로 이동한다.
- JavaScript가 꺼진 환경을 위한 수동 이동 링크를 표시한다.
- HTML 또는 JavaScript에 삽입되는 동적 값은 모두 escape 처리한다.

앱 딥링크는 best-effort로 취급한다. 웹 fallback은 항상 동작해야 하는 신뢰 경로다.

## User-Agent 정책

User-Agent 감지는 이동 전략을 선택하기 위해서만 사용하고, 접근 제어에는 사용하지 않는다.

MVP 감지 기준:

- Android: User-Agent에 `Android` 포함
- iOS: User-Agent에 `iPhone`, `iPad`, `iPod` 중 하나 포함
- 카카오톡 인앱 브라우저: User-Agent에 `KAKAOTALK` 포함
- 데스크톱 또는 알 수 없는 환경: 웹 fallback만 사용

카카오톡 감지 여부는 문제 추적을 위해 로그에 남긴다. 단, 카카오톡이 아닌 브라우저에서도 정상 동작해야 한다.

## 보안 요구사항

서버가 오픈 리다이렉트로 악용되지 않아야 한다.

필수 통제:

- 대상 URL은 `https:`만 허용한다.
- 설정된 호스트와 정확히 일치하는 hostname만 허용한다.
- `javascript:`, `data:`, `file:`, `intent:`, `blob:`, `vbscript:` 같은 위험한 scheme은 차단한다.
- username 또는 password가 포함된 대상 URL은 거부한다.
- 디코딩된 URL 길이는 `2048`자로 제한한다.
- `/r`에 rate limit을 적용한다.
- 기본 로그에는 전체 query string을 남기지 않는다.
- 공개 에러 메시지는 일반화한다.

## 설정 계약

구현, 배포, 운영 문서가 공유하는 환경 변수:

| 이름 | 기본값 | 용도 |
| --- | --- | --- |
| `PORT` | `3002` | 내부 HTTP 리스너 포트 |
| `BASE_URL` | 미설정 | 공개 HTTPS origin, 링크 생성 또는 진단용 |
| `ALLOWED_HOSTS` | `amazon.com,www.amazon.com` | 쉼표로 구분한 정확 일치 호스트 allowlist |
| `FALLBACK_DELAY_MS` | `1200` | 앱 실행 시도 후 fallback 대기 시간 |
| `RATE_LIMIT_WINDOW_MS` | `60000` | rate limit 시간 창 |
| `RATE_LIMIT_MAX` | `120` | IP별 시간 창 내 최대 요청 수 |
| `LOG_LEVEL` | `info` | 애플리케이션 로그 레벨 |

## 완료 기준

- `/health`가 정상 응답한다.
- 유효한 아마존 HTTPS URL은 리다이렉트 HTML을 반환한다.
- 유효하지 않거나 안전하지 않거나 allowlist에 없는 URL은 `400`을 반환한다.
- HTML에는 즉시 이동, 시간 기반 fallback, 수동 링크가 포함된다.
- 카카오톡 여부, OS 계열, 검증 결과, 대상 호스트가 로그로 확인되며 전체 민감 URL은 기본적으로 노출하지 않는다.
