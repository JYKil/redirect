# Jenkins + Docker 자동 배포 문서

## 요약

GitLab에 push하면 Jenkins가 이 저장소의 `Jenkinsfile`을 실행하고, Docker 이미지를 빌드한 뒤 `docker compose up -d`로 `redirect-server` 컨테이너를 재기동한다.

운영 구조:

```text
GitLab push
  -> Jenkins pipeline
  -> docker compose build
  -> docker compose run redirect-server npm test
  -> docker compose up -d
  -> Nginx HTTPS
  -> http://127.0.0.1:3001
  -> redirect-server container
```

## 추가된 파일

- `Dockerfile`: Node.js 20 Alpine 기반 앱 이미지
- `docker-compose.yml`: `redirect-server` 컨테이너 실행 정의
- `.dockerignore`: 이미지 빌드 제외 파일
- `Jenkinsfile`: GitLab push 기반 Jenkins 배포 파이프라인

## 서버 사전 준비

Jenkins가 실행되는 배포 서버에 Docker와 Compose plugin이 필요하다.

```sh
sudo apt update
sudo apt install -y ca-certificates curl gnupg
sudo install -m 0755 -d /etc/apt/keyrings
curl -fsSL https://download.docker.com/linux/ubuntu/gpg \
  | sudo gpg --dearmor -o /etc/apt/keyrings/docker.gpg
sudo chmod a+r /etc/apt/keyrings/docker.gpg

echo \
  "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.gpg] https://download.docker.com/linux/ubuntu \
  $(. /etc/os-release && echo "$VERSION_CODENAME") stable" \
  | sudo tee /etc/apt/sources.list.d/docker.list > /dev/null

sudo apt update
sudo apt install -y docker-ce docker-ce-cli containerd.io docker-buildx-plugin docker-compose-plugin
```

Jenkins 사용자가 Docker를 실행할 수 있어야 한다.

```sh
sudo usermod -aG docker jenkins
sudo systemctl restart jenkins
```

권한 적용 후 Jenkins에서 아래 명령이 성공해야 한다.

```sh
docker ps
docker compose version
```

## 운영 환경 변수

Jenkinsfile은 `/etc/redirect-server.env` 파일을 사용한다. 서버에 아래 파일을 생성한다.

```sh
sudo cp deploy/redirect-server.env.example /etc/redirect-server.env
sudo chown root:jenkins /etc/redirect-server.env
sudo chmod 640 /etc/redirect-server.env
```

실제 도메인에 맞게 `BASE_URL`을 수정한다.

```sh
PORT=3001
BASE_URL=https://go.example.com
ALLOWED_HOSTS=amazon.com,www.amazon.com
FALLBACK_DELAY_MS=1200
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=120
LOG_LEVEL=info
NODE_ENV=production
```

## Jenkins Job 설정

Jenkins에 필요한 플러그인:

- Pipeline
- Git
- GitLab
- Docker Pipeline은 필수는 아니지만 설치되어 있어도 문제 없다.

Jenkins 관리 화면에서 GitLab connection 이름을 `gitlab`로 등록한다. 이름을 다르게 쓸 경우 `Jenkinsfile`의 `gitLabConnection('gitlab')` 값을 바꾼다.

Job은 Pipeline 또는 Multibranch Pipeline으로 만든다.

- Definition: Pipeline script from SCM
- SCM: Git
- Repository URL: 이 GitLab 저장소 URL
- Credentials: GitLab 접근 credential
- Branch: `main`
- Script Path: `Jenkinsfile`

Jenkins workspace는 `Jenkinsfile`에 따라 `/opt/redirect-server`를 사용한다. 이 경로를 Jenkins가 쓸 수 있어야 한다.

```sh
sudo mkdir -p /opt/redirect-server
sudo chown -R jenkins:jenkins /opt/redirect-server
```

## GitLab Webhook 설정

GitLab 프로젝트의 `Settings > Webhooks`에서 Jenkins webhook을 추가한다.

URL 예시:

```text
http://<jenkins-host>/project/<jenkins-job-name>
```

또는 Multibranch/GitLab plugin 구성에 맞는 Jenkins 제공 URL을 사용한다.

체크 항목:

- Push events
- Merge request events는 필요할 때만 사용

Webhook 저장 후 `Test > Push events`로 Jenkins Job이 실행되는지 확인한다.

## Nginx 설정

컨테이너는 호스트의 `127.0.0.1:3001`에만 노출된다. 외부 HTTPS는 Nginx가 담당한다.

`deploy/nginx-redirect-server.conf`를 복사해서 도메인을 수정한다.

```sh
sudo cp deploy/nginx-redirect-server.conf /etc/nginx/sites-available/redirect-server
sudo vi /etc/nginx/sites-available/redirect-server
```

예시:

```nginx
server {
    listen 80;
    server_name go.example.com;

    location / {
        proxy_pass http://127.0.0.1:3001;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

사이트를 활성화한다.

```sh
sudo ln -s /etc/nginx/sites-available/redirect-server /etc/nginx/sites-enabled/redirect-server
sudo nginx -t
sudo systemctl reload nginx
```

Let's Encrypt 인증서를 발급한다.

```sh
sudo apt install -y certbot python3-certbot-nginx
sudo certbot --nginx -d go.example.com
```

인증서 발급 후 Nginx 설정이 HTTPS로 갱신되었는지 확인한다.

```sh
sudo nginx -t
sudo systemctl reload nginx
curl -fsS https://go.example.com/health
```

## 방화벽

외부에는 SSH, HTTP, HTTPS만 연다. 앱 포트 `3001`는 `127.0.0.1`에만 바인딩되므로 외부로 열 필요가 없다.

```sh
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

## 수동 배포 확인

Jenkins 연결 전 서버에서 직접 검증할 수 있다.

```sh
REDIRECT_ENV_FILE=/etc/redirect-server.env docker compose build --pull
REDIRECT_ENV_FILE=/etc/redirect-server.env docker compose run --rm --no-deps redirect-server npm test
REDIRECT_ENV_FILE=/etc/redirect-server.env docker compose up -d --force-recreate
curl -fsS http://127.0.0.1:3001/health
BASE_URL=http://127.0.0.1:3001 ./scripts/smoke-test.sh
```

공개 도메인까지 확인한다.

```sh
curl -fsS https://go.example.com/health
BASE_URL=https://go.example.com ./scripts/smoke-test.sh
```

## 운영 명령

로그 확인:

```sh
docker compose logs -f redirect-server
```

재시작:

```sh
REDIRECT_ENV_FILE=/etc/redirect-server.env docker compose restart redirect-server
```

상태 확인:

```sh
docker compose ps
curl -fsS http://127.0.0.1:3001/health
```

## 기존 systemd 배포와의 관계

Docker 배포를 사용하면 `deploy/redirect-server.service` 기반 systemd 서비스는 사용하지 않는다. 기존 systemd 서비스가 이미 떠 있다면 Docker 컨테이너와 포트 `3001`가 충돌할 수 있으므로 중지한다.

```sh
sudo systemctl disable --now redirect-server
```

Nginx 설정은 그대로 사용할 수 있다. 핵심은 Nginx가 `http://127.0.0.1:3001`로 프록시하고, Docker Compose가 컨테이너를 같은 주소에 바인딩하는 것이다.

## 완료 기준

- GitLab push 시 Jenkins Job이 자동 실행된다.
- Jenkins의 빌드, 테스트, 배포, 헬스체크, 스모크 테스트 stage가 모두 성공한다.
- `docker compose ps`에서 `redirect-server`가 Up 상태다.
- `https://<domain>/health`가 `{"status":"ok"}`를 반환한다.
- `BASE_URL=https://<domain> ./scripts/smoke-test.sh`가 통과한다.
