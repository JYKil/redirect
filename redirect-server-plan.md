# 웹 리다이렉트 서버 계획서

## 목표

카카오톡 대화방에 원본 링크 대신 내 서버의 중간 링크를 공유하고, 사용자가 링크를 누르면 카카오톡 인앱 브라우저가 잠시 열렸다가 최종 목적지인 아마존 앱 또는 아마존 웹 페이지로 이동하도록 하는 가벼운 웹 리다이렉트 서버를 만든다.

예시 원본 링크:

```text
https://www.amazon.com/dp/B08R283HC3
```

예시 공유 링크:

```text
https://my-domain.example/r?url=https%3A%2F%2Fwww.amazon.com%2Fdp%2FB08R283HC3
```

## 핵심 원리

1. 미니 PC 리눅스 서버에서 HTTP/HTTPS 웹 서버를 실행한다.
2. 공유할 원본 링크를 직접 보내지 않고, 내 서버의 리다이렉트 URL에 원본 링크를 파라미터로 담아 보낸다.
3. 카카오톡에서 해당 링크를 누르면 카카오톡 인앱 브라우저가 먼저 내 서버 페이지를 연다.
4. 서버가 짧은 HTML 페이지를 반환하고, 페이지 안의 JavaScript가 즉시 앱 링크 또는 웹 링크로 이동을 시도한다.
5. 앱 실행이 실패하거나 환경이 맞지 않으면 원본 웹 링크로 fallback 한다.

## 권장 기술 스택

- 서버: Node.js + Express 또는 Python + FastAPI
- 프론트 페이지: 서버가 동적으로 생성하는 단일 HTML
- 배포: Linux systemd 서비스
- 리버스 프록시: Nginx
- HTTPS 인증서: Certbot + Let's Encrypt
- 로그: 서버 access log + 애플리케이션 redirect log

## Phase 1. 요구사항 정리 및 리다이렉트 정책 설계

### 목표

어떤 링크를 허용할지, 어떤 환경에서 앱 실행을 시도할지, 실패 시 어디로 보낼지 정책을 정한다.

### 주요 작업

- 지원할 도메인 범위 정의: 예를 들어 `amazon.com`, `www.amazon.com`만 허용
- URL 파라미터 이름 결정: 예를 들어 `/r?url=...`
- 허용되지 않은 URL 처리 방식 정의
- iOS, Android, PC 브라우저별 동작 구분
- 카카오톡 인앱 브라우저 User-Agent 감지 여부 결정
- 앱 실행 실패 시 fallback 시간 결정: 예를 들어 800ms-1500ms

### 산출물

- 리다이렉트 정책 문서
- 허용 도메인 목록
- fallback 규칙

### Phase 프롬프트

한글: 카카오톡 인앱 브라우저를 거쳐 아마존 링크로 이동하는 중간 리다이렉트 서버의 요구사항과 보안 정책을 정리해줘.

English: Define the requirements and security policy for a middle-man redirect server that opens Amazon links through the KakaoTalk in-app browser.

## Phase 2. 최소 기능 서버 구현

### 목표

`/r?url=...` 요청을 받아 안전하게 검증한 뒤, 자동 이동 HTML을 반환하는 최소 서버를 만든다.

### 주요 작업

- 웹 서버 프로젝트 생성
- `/health` 엔드포인트 추가
- `/r` 엔드포인트 추가
- `url` 파라미터 파싱
- URL 디코딩 및 형식 검증
- 허용 도메인 검사
- 자동 리다이렉트 HTML 생성
- 잘못된 요청에 대한 에러 페이지 생성

### 기본 동작

```text
GET /r?url=https%3A%2F%2Fwww.amazon.com%2Fdp%2FB08R283HC3
```

서버는 다음을 포함한 HTML을 반환한다.

- JavaScript 즉시 이동 코드
- 앱 링크 시도 코드
- 일정 시간 후 원본 웹 링크 fallback
- JavaScript가 꺼진 환경을 위한 수동 이동 링크

### Phase 프롬프트

한글: `/r?url=` 형식의 요청을 받아 허용된 아마존 URL만 자동 리다이렉트 HTML로 응답하는 최소 웹 서버를 구현해줘.

English: Implement a minimal web server that accepts `/r?url=` requests and returns auto-redirect HTML only for allowed Amazon URLs.

## Phase 3. 모바일 앱 실행 및 Fallback 로직 구현

### 목표

모바일 환경에서 아마존 앱 실행을 우선 시도하고, 실패하면 원본 웹 링크로 이동하도록 만든다.

### 주요 작업

- User-Agent 기반 iOS, Android, PC 구분
- 아마존 앱 딥링크 또는 앱 링크 후보 생성
- 앱 실행 시도 후 fallback 타이머 적용
- PC 환경에서는 바로 웹 링크로 이동
- 카카오톡 인앱 브라우저에서 동작 확인

### 주의사항

아마존 앱 딥링크 방식은 OS, 앱 설치 여부, 브라우저 정책에 따라 달라질 수 있다. 구현 전 실제 기기에서 최신 동작을 반드시 검증해야 한다.

### Phase 프롬프트

한글: 모바일 OS와 카카오톡 인앱 브라우저를 감지해서 아마존 앱 실행을 먼저 시도하고 실패하면 웹 링크로 이동하는 JavaScript 로직을 작성해줘.

English: Write JavaScript that detects the mobile OS and KakaoTalk in-app browser, tries to open the Amazon app first, and falls back to the web link if it fails.

## Phase 4. 보안 강화

### 목표

중간 리다이렉트 서버가 오픈 리다이렉트나 악성 링크 전달 서버로 악용되지 않도록 제한한다.

### 주요 작업

- 허용 도메인 allowlist 적용
- `http` 대신 `https`만 허용
- URL 길이 제한
- 위험한 scheme 차단: `javascript:`, `data:`, `file:`, `intent:` 등
- 요청 빈도 제한
- 기본 로그에 민감 정보가 남지 않도록 정리
- 에러 메시지에서 내부 정보 노출 방지

### Phase 프롬프트

한글: 리다이렉트 서버가 오픈 리다이렉트로 악용되지 않도록 URL 검증, 도메인 allowlist, rate limit을 추가해줘.

English: Add URL validation, a domain allowlist, and rate limiting so the redirect server cannot be abused as an open redirect.

## Phase 5. 테스트 및 실제 기기 검증

### 목표

서버 로직, 보안 검증, 모바일 동작을 테스트한다.

### 주요 작업

- 단위 테스트 작성
- 허용 URL 테스트
- 차단 URL 테스트
- URL 인코딩 테스트
- 카카오톡 인앱 브라우저 실제 클릭 테스트
- iPhone, Android 각각에서 앱 설치/미설치 상태 테스트
- PC 브라우저 fallback 테스트

### 테스트 시나리오

```text
정상: https://www.amazon.com/dp/B08R283HC3
차단: https://evil.example/phishing
차단: javascript:alert(1)
차단: http://www.amazon.com/dp/B08R283HC3
차단: https://www.amazon.com.evil.example/dp/B08R283HC3
```

### Phase 프롬프트

한글: 아마존 URL 리다이렉트 서버의 정상 케이스, 차단 케이스, 모바일 fallback 케이스를 검증하는 테스트를 작성해줘.

English: Write tests for valid Amazon redirects, blocked malicious URLs, and mobile fallback behavior in the redirect server.

## Phase 6. 리눅스 서버 배포

### 목표

미니 PC 리눅스 서버에서 안정적으로 실행되도록 배포한다.

### 주요 작업

- 서버에 런타임 설치
- 애플리케이션 배포 경로 생성
- 환경 변수 설정
- systemd 서비스 파일 작성
- Nginx 리버스 프록시 설정
- HTTPS 인증서 발급
- 방화벽 포트 설정
- 자동 재시작 설정

### Phase 프롬프트

한글: 미니 PC 리눅스 서버에서 리다이렉트 웹 서버를 systemd 서비스와 Nginx HTTPS 리버스 프록시로 배포하는 절차를 작성해줘.

English: Write the deployment steps for running the redirect web server on a Linux mini PC using systemd and an Nginx HTTPS reverse proxy.

## Phase 7. 운영, 모니터링, 개선

### 목표

운영 중 장애를 빠르게 확인하고, 링크 동작 실패 원인을 추적할 수 있게 만든다.

### 주요 작업

- `/health` 모니터링
- redirect 성공/차단 로그 기록
- 도메인별 요청 수 확인
- 비정상 요청 탐지
- 모바일 실패 사례 기록
- 서버 업데이트 절차 정리

### Phase 프롬프트

한글: 리다이렉트 서버의 헬스체크, 로그, 장애 대응, 업데이트 절차를 포함한 운영 문서를 작성해줘.

English: Create an operations document for the redirect server covering health checks, logs, incident response, and update procedures.

## 전체 작업 순서와 병렬 가능 구조

이 구조는 서브에이전트를 여러 개 사용해 구현할 때 기준으로 삼는다. 같은 묶음 안의 phase는 서로 직접 의존하지 않으므로 병렬로 진행할 수 있다. 단, 병렬 작업이 끝난 뒤에는 통합 담당자가 결과를 합쳐 충돌과 정책 불일치를 확인해야 한다.

## Phase 간 의존성

| Phase | 작업 | 선행 조건 | 병렬 가능 여부 |
| --- | --- | --- | --- |
| Phase 1 | 요구사항 정리 및 리다이렉트 정책 설계 | 없음 | Phase 6, Phase 7 초안과 병렬 가능 |
| Phase 2 | 최소 기능 서버 구현 | Phase 1의 URL 정책 초안 | Phase 3 조사, Phase 6 인프라 준비와 병렬 가능 |
| Phase 3 | 모바일 앱 실행 및 fallback 로직 구현 | Phase 1의 대상 링크 정책 | Phase 2, Phase 4, Phase 6과 병렬 가능 |
| Phase 4 | 보안 강화 | Phase 1의 allowlist 정책, Phase 2의 서버 구조 | Phase 3, Phase 5 테스트 설계와 병렬 가능 |
| Phase 5 | 테스트 및 실제 기기 검증 | Phase 2, Phase 3, Phase 4의 구현 결과 | 테스트 설계는 Phase 2-4와 병렬 가능, 최종 검증은 이후 진행 |
| Phase 6 | 리눅스 서버 배포 | 런타임 선택만 필요 | Phase 1, Phase 2, Phase 3, Phase 4와 병렬 가능 |
| Phase 7 | 운영, 모니터링, 개선 | 로그/헬스체크 방향만 필요 | Phase 1, Phase 6과 병렬 가능, 최종 반영은 Phase 2 이후 |

## 추천 서브에이전트 분배

### Wave 1. 동시에 시작 가능

```text
Agent A: Phase 1 요구사항/정책 설계
Agent B: Phase 6 배포 환경 조사 및 systemd/Nginx 초안 작성
Agent C: Phase 7 운영 문서, 로그 포맷, 헬스체크 기준 초안 작성
```

Wave 1 산출물:

- `docs/redirect-policy.md`: Phase 1 요구사항, URL 검증 정책, fallback 규칙
- `docs/deployment-draft.md`: Phase 6 Node.js/systemd/Nginx/HTTPS 배포 초안, 내부 포트 `3002`
- `docs/operations-draft.md`: Phase 7 헬스체크, 로그 포맷, 장애 대응, 업데이트 절차 초안

Phase 1이 완전히 끝나지 않아도 Phase 6과 Phase 7은 초안을 만들 수 있다. 다만 런타임이 Node.js인지 Python인지 정해지면 배포 파일과 운영 문서를 그 선택에 맞춰 수정해야 한다.

### Wave 2. Phase 1 초안 이후 병렬 가능

```text
Agent A: Phase 2 최소 기능 서버 구현
Agent B: Phase 3 모바일 앱 실행 및 fallback JavaScript 구현
Agent C: Phase 4 URL 검증, allowlist, rate limit 보안 구현
Agent D: Phase 5 테스트 케이스 설계
```

Wave 2 산출물:

- `package.json`, `server.js`, `src/app.js`: Node.js + Express 서버, `/health`, `/r` 엔드포인트
- `src/redirectPage.js`: 모바일 앱 실행 시도와 웹 fallback HTML/JavaScript
- `src/config.js`, `src/validation.js`, `src/rateLimit.js`, `src/logging.js`: 환경 변수, URL 검증, rate limit, 안전 로그 유틸
- `test/`: 허용/차단 URL 검증과 서버 엔드포인트 자동화 테스트

Phase 2, Phase 3, Phase 4는 같은 서버 코드 안에서 만날 가능성이 높다. 충돌을 줄이려면 파일 책임을 나누는 것이 좋다.

예시:

```text
Agent A: 서버 라우팅과 기본 HTML 응답 담당
Agent B: redirect HTML 안의 client-side JavaScript 담당
Agent C: URL 검증 모듈과 rate limit middleware 담당
Agent D: 테스트 파일만 담당
```

### Wave 3. 통합 이후 진행

```text
Agent A: Phase 5 자동화 테스트 실행 및 실패 수정
Agent B: Phase 6 실제 배포 스크립트와 서버 설정 최종화
Agent C: Phase 7 운영 문서 최종 반영
```

Wave 3 산출물:

- `deploy/`: systemd 서비스, Nginx 설정, 운영 환경 변수 샘플
- `scripts/smoke-test.sh`: `/health`, 정상 리다이렉트, 차단 리다이렉트 스모크 테스트
- `docs/deployment-draft.md`, `docs/operations-draft.md`: 실제 구현과 배포 파일 기준으로 최종 갱신
- 최종 검증: `npm test`, 로컬 `3002` 스모크 테스트

이 단계는 Phase 2-4 구현 결과가 합쳐진 뒤 진행한다. 특히 테스트와 배포는 실제 엔드포인트 이름, 포트, 환경 변수, 로그 포맷이 확정된 뒤 최종화해야 한다.

## 같이 구현 가능한 Phase 조합

- Phase 1, Phase 6, Phase 7은 같이 시작 가능하다.
- Phase 2와 Phase 3은 Phase 1의 기본 정책이 정해지면 같이 구현 가능하다.
- Phase 3과 Phase 4는 서로 다른 모듈로 나누면 같이 구현 가능하다.
- Phase 2, Phase 4, Phase 5의 테스트 설계는 같이 진행 가능하다.
- Phase 6은 서버 런타임만 정해지면 Phase 2-4와 같이 준비 가능하다.
- Phase 5의 최종 실행은 Phase 2, Phase 3, Phase 4가 합쳐진 뒤 해야 한다.
- Phase 7의 초안은 언제든 가능하지만, 최종 운영 문서는 Phase 2와 Phase 6 이후 확정하는 것이 좋다.

## 병렬 구현 시 주의할 충돌 지점

- Phase 2와 Phase 4는 `/r` 라우트와 요청 검증 코드에서 충돌할 수 있다.
- Phase 2와 Phase 3은 자동 리다이렉트 HTML 템플릿에서 충돌할 수 있다.
- Phase 4와 Phase 5는 어떤 URL을 허용/차단할지 기준이 다르면 테스트가 깨질 수 있다.
- Phase 6과 Phase 7은 포트, 환경 변수, 로그 경로 이름을 공유해야 한다.
- 모든 agent는 `ALLOWED_HOSTS`, `PORT`, `BASE_URL`, `RATE_LIMIT_*` 같은 환경 변수 이름을 맞춰야 한다.

## 전체 흐름 다이어그램

```text
Wave 1:
  Phase 1 ─┬─ Phase 2 ─┬─ Phase 5 final test
           │            ├─ Phase 6 final deploy
           │            └─ Phase 7 final operations doc
  Phase 6 ─┤
  Phase 7 ─┘

Wave 2:
  Phase 2 ─┬─ integration
  Phase 3 ─┤
  Phase 4 ─┤
  Phase 5 test design ─┘

Wave 3:
  integration ── Phase 5 final test ── Phase 6 deploy ── Phase 7 operations
```

## 구현 시 우선순위

1. 허용 도메인 검증을 가장 먼저 구현한다.
2. 앱 실행보다 웹 fallback을 먼저 안정화한다.
3. 실제 카카오톡 인앱 브라우저 테스트는 초기에 한 번, 배포 직전에 한 번 수행한다.
4. HTTPS 적용 전에는 카카오톡 공유 테스트 결과가 실제 운영과 다를 수 있으므로 최종 검증은 HTTPS 환경에서 한다.
5. 앱 딥링크는 브라우저와 OS 정책에 영향을 받으므로 실패 가능성을 전제로 fallback UX를 반드시 제공한다.

## MVP 완료 기준

- `/health`가 정상 응답한다.
- `/r?url=`로 전달된 정상 아마존 HTTPS 링크가 이동 페이지를 반환한다.
- 허용되지 않은 도메인과 위험한 scheme은 차단된다.
- 카카오톡 인앱 브라우저에서 링크 클릭 시 앱 실행 또는 웹 fallback이 동작한다.
- Linux 서버에서 systemd로 자동 실행된다.
- HTTPS 도메인으로 접속 가능하다.

## MVP 이후 개선 아이디어

- 짧은 링크 ID 방식 추가: `/a/B08R283HC3`
- 관리자용 링크 생성 페이지 추가
- QR 코드 생성 기능 추가
- 클릭 수 통계 추가
- 여러 쇼핑몰 도메인 allowlist 확장
- 실패율이 높은 User-Agent 분석
