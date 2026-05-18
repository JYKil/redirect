# 배포 문서

## 요약

리다이렉트 서버를 리눅스 미니 PC에서 Node.js 서비스로 실행하고, Nginx와 Let's Encrypt HTTPS 뒤에 배치하는 절차를 정리한다.

배포 기본값:

- 런타임: Node.js LTS
- 애플리케이션 경로: `/opt/redirect-server`
- 서비스 사용자: `redirect`
- 내부 앱 포트: `3001`
- 공개 도메인: `BASE_URL`로 설정, 예: `https://go.example.com`
- 리버스 프록시: Nginx
- TLS 인증서: Certbot + Let's Encrypt

## 서버 준비

기본 패키지를 설치한다.

```sh
sudo apt update
sudo apt install -y nodejs npm nginx certbot python3-certbot-nginx
```

전용 사용자와 애플리케이션 디렉터리를 만든다.

```sh
sudo useradd --system --home /opt/redirect-server --shell /usr/sbin/nologin redirect
sudo mkdir -p /opt/redirect-server
sudo chown redirect:redirect /opt/redirect-server
```

애플리케이션 파일을 `/opt/redirect-server`에 배포한 뒤 production 의존성을 설치한다.

```sh
cd /opt/redirect-server
sudo -u redirect npm ci --omit=dev
```

## 환경 변수 파일

`deploy/redirect-server.env.example`을 참고해서 `/etc/redirect-server.env`를 만든다.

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

환경 변수 파일 권한을 제한한다.

```sh
sudo chown root:redirect /etc/redirect-server.env
sudo chmod 640 /etc/redirect-server.env
```

## systemd 서비스

`deploy/redirect-server.service`를 `/etc/systemd/system/redirect-server.service`로 복사한다.

```ini
[Unit]
Description=Redirect Server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=redirect
Group=redirect
WorkingDirectory=/opt/redirect-server
EnvironmentFile=/etc/redirect-server.env
ExecStart=/usr/bin/node server.js
Restart=always
RestartSec=5
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=full
ProtectHome=true

[Install]
WantedBy=multi-user.target
```

서비스를 활성화하고 시작한다.

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now redirect-server
sudo systemctl status redirect-server
```

## Nginx 리버스 프록시

Nginx 설치, 방화벽, HTTPS 인증서 발급, 문제 해결의 상세 절차는 [nginx_setting.md](./nginx_setting.md)를 기준으로 한다.

`deploy/nginx-redirect-server.conf`를 참고해서 `server_name`을 실제 도메인으로 바꾼 뒤 `/etc/nginx/sites-available/redirect-server`에 배치한다.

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

HTTPS 인증서를 발급한다.

```sh
sudo certbot --nginx -d go.example.com
```

Certbot 완료 후 공개 엔드포인트를 검증한다.

```sh
curl -i https://go.example.com/health
curl -i 'https://go.example.com/r?url=https%3A%2F%2Fwww.amazon.com%2Fdp%2FB08R283HC3'
```

또는 프로젝트의 스모크 테스트를 실행한다.

```sh
BASE_URL=https://go.example.com ./scripts/smoke-test.sh
```

## 방화벽

외부에서는 SSH, HTTP, HTTPS만 허용한다.

```sh
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

## 배포 완료 기준

- `systemctl status redirect-server`가 active 상태다.
- `https://<domain>/health`가 정상 응답한다.
- `https://<domain>/r?url=<encoded-amazon-url>`이 리다이렉트 HTML을 반환한다.
- `BASE_URL=https://<domain> ./scripts/smoke-test.sh`가 통과한다.
- Nginx가 유효한 인증서로 HTTPS를 제공한다.
- 앱은 로컬 포트 `3001` 외에는 직접 노출되지 않는다.
