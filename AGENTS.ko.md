# AGENTS.ko.md

## 프로젝트 개요

이 저장소는 CommonJS 기반의 작은 Node.js/Express 리다이렉트 서버다.

주요 동작:

- `GET /health`는 JSON 헬스체크 응답을 반환한다.
- `GET /r?url=...`은 인코딩된 Amazon HTTPS URL을 검증한다.
- 유효한 대상 URL은 모바일 앱 실행을 시도하고 원본 HTTPS URL로 fallback하는 HTML을 반환한다.
- 유효하지 않거나 안전하지 않은 대상 URL은 `400`을 반환한다.

기본 내부 포트는 `3001`이다. 운영 트래픽은 Nginx HTTPS를 통해 들어오고 `http://127.0.0.1:3001`로 프록시되는 구성을 기준으로 한다.

## 저장소 구조

- `server.js`: 애플리케이션 진입점
- `src/app.js`: Express 앱과 라우트
- `src/config.js`: 환경 변수 파싱과 기본값
- `src/validation.js`: 대상 URL 검증
- `src/redirectPage.js`: 리다이렉트 HTML 생성
- `src/rateLimit.js`: 인메모리 rate limit middleware
- `src/logging.js`: 민감 정보 노출을 줄인 요청 로그
- `test/`: Node test runner 기반 테스트
- `scripts/smoke-test.sh`: 실행 중인 서버 대상 스모크 테스트
- `deploy/`: systemd, Nginx, 환경 변수 예시
- `docs/`: 배포, 운영, Nginx, 리다이렉트 정책 문서
- `Dockerfile`, `docker-compose.yml`, `Jenkinsfile`: 컨테이너와 CI 배포 지원 파일

## 개발 명령

의존성 설치:

```sh
npm install
```

앱 실행:

```sh
npm start
```

프로젝트 기본 포트를 명시해서 실행:

```sh
PORT=3001 npm start
```

테스트 실행:

```sh
npm test
```

실행 중인 로컬 서버에 대해 스모크 테스트:

```sh
BASE_URL=http://127.0.0.1:3001 npm run smoke
```

Docker Compose 설정 검증:

```sh
docker compose config
```

## 코딩 지침

- 현재 코드 스타일처럼 CommonJS를 유지한다. `require`와 `module.exports`를 사용한다.
- Node.js 18 이상에서 동작하도록 유지한다.
- 현재 `src/` 구조에 맞춰 작고 명확한 모듈을 선호한다.
- 의미 있는 복잡도를 줄이는 경우가 아니라면 의존성을 추가하지 않는다.
- 주석은 적게 쓰고, 필요한 맥락을 줄 때만 작성한다.
- 현재 개인정보 보호 방침을 유지한다. 기본 로그에 전체 대상 URL이나 민감한 raw query string을 남기지 않는다.
- URL 검증은 엄격하게 유지한다. host, protocol, credential, 길이 제한을 완화해야 한다면 테스트와 `docs/redirect-policy.md`를 함께 수정한다.
- 명시적으로 포트 변경을 요청받지 않는 한 로컬 및 내부 서비스 예시는 `3001`을 사용한다.

## 보안 지침

리다이렉트 엔드포인트가 오픈 리다이렉트로 악용되지 않아야 한다.

다음 통제를 유지한다.

- 대상 URL은 `https:`만 허용한다.
- hostname은 allowlist와 정확히 일치해야 한다.
- `amazon.com.evil.example` 같은 suffix 우회는 계속 차단해야 한다.
- username 또는 password가 포함된 URL은 계속 차단해야 한다.
- `javascript:`, `data:`, `file:`, `intent:` 같은 위험한 scheme은 계속 차단해야 한다.
- 디코딩된 대상 URL이 설정된 최대 길이를 넘으면 계속 차단해야 한다.
- `/r`에는 rate limit을 유지해야 한다.

리다이렉트 동작을 변경할 때는 테스트와 `docs/redirect-policy.md`를 함께 갱신한다.

## 테스트 지침

코드 변경 후에는 `npm test`를 실행한다.

배포, 포트, 환경 변수, Docker, Nginx 예시에 영향을 주는 변경이라면 아래도 실행한다.

```sh
docker compose config
```

서버가 실행 중이면 아래 스모크 테스트도 실행한다.

```sh
BASE_URL=http://127.0.0.1:3001 ./scripts/smoke-test.sh
```

로컬에서 Docker daemon을 사용할 수 없다면 Docker 검증을 했다고 표현하지 말고, 실행하지 못한 이유를 최종 응답에 명확히 남긴다.

## 문서 지침

동작을 바꾸면 아래 문서를 함께 맞춘다.

- `README.md`: 사용자용 설치, 실행, 테스트, 배포 요약
- `docs/redirect-policy.md`: 검증 및 보안 정책
- `docs/deployment-draft.md`: systemd 배포 메모
- `docs/nginx_setting.md`: Nginx 설치, 프록시, TLS, 문제 해결
- `docs/operations-draft.md`: 운영 점검과 장애 대응
- `deploy/redirect-server.env.example`: 환경 변수 기본값
- `deploy/nginx-redirect-server.conf`: Nginx 프록시 대상

내부 포트를 변경할 때는 코드, 배포 파일, 테스트/스크립트, 문서를 한 번에 갱신한다.

## 배포 참고

이 저장소에는 두 가지 배포 관련 경로가 있다.

- `Dockerfile`, `docker-compose.yml`, `Jenkinsfile`을 통한 Docker/Jenkins 지원
- `deploy/`와 `docs/` 아래의 systemd/Nginx 운영 예시

Jenkins가 서비스를 빌드하고 배포하는 데 Nginx가 필수는 아니다. 하지만 공개 HTTPS 도메인으로 운영하는 권장 구성에는 Nginx가 필요하다.

권장 공개 경로:

```text
user -> Nginx 80/443 -> http://127.0.0.1:3001 -> redirect-server
```

## Git 작업 지침

- 명시적으로 요청받지 않은 사용자 변경은 되돌리지 않는다.
- 요청받은 작업 범위 안에서만 수정한다.
- 커밋 전에는 `git status --short`를 확인한다.
- 커밋 메시지는 동작 또는 문서 변경 내용을 간결하게 설명한다.
