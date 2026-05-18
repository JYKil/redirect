# Nginx 설치 및 설정 문서

## 요약

이 문서는 `redirect-server` 앞단에 Nginx를 설치하고, 외부 HTTPS 요청을 내부 앱 포트 `127.0.0.1:3001`로 전달하는 방법을 정리한다.

구성 목표:

```text
사용자
  -> https://go.example.com
  -> Nginx 80/443
  -> http://127.0.0.1:3001
  -> redirect-server
```

Nginx는 외부 도메인, HTTPS 인증서, 리버스 프록시를 담당한다. `redirect-server` 앱은 외부에 직접 노출하지 않고 로컬 포트 `3001`에서만 받는 구성을 권장한다.

## 전제 조건

- Ubuntu 또는 Debian 계열 리눅스 서버
- 서버에 접속 가능한 SSH 계정
- `sudo` 권한
- 실제 사용할 도메인, 예: `go.example.com`
- 도메인의 DNS A 레코드가 서버 공인 IP를 바라보도록 설정되어 있어야 함
- 앱이 서버 내부에서 `http://127.0.0.1:3001`로 정상 응답해야 함

앱 내부 응답 확인:

```sh
curl -fsS http://127.0.0.1:3001/health
```

정상 응답:

```json
{"status":"ok"}
```

이 단계가 실패하면 Nginx 설정 전에 `redirect-server` 실행 상태부터 정상화해야 한다.

## Nginx 설치

패키지 목록을 갱신하고 Nginx를 설치한다.

```sh
sudo apt update
sudo apt install -y nginx
```

설치 후 서비스 상태를 확인한다.

```sh
sudo systemctl status nginx
```

실행 중이 아니라면 시작하고 부팅 시 자동 실행되도록 설정한다.

```sh
sudo systemctl enable --now nginx
```

Nginx 버전 확인:

```sh
nginx -v
```

## 방화벽 설정

UFW를 사용하는 서버라면 SSH, HTTP, HTTPS를 허용한다.

```sh
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw status
```

UFW가 비활성화되어 있고 사용할 계획이라면 활성화한다.

```sh
sudo ufw enable
sudo ufw status
```

주의: 원격 서버에서 작업 중이면 `OpenSSH` 허용을 먼저 적용한 뒤 `ufw enable`을 실행해야 SSH 연결이 끊기지 않는다.

## 기본 사이트 비활성화

Ubuntu 기본 Nginx 사이트가 켜져 있으면 불필요한 기본 페이지가 응답할 수 있다. 운영 도메인만 명확히 쓰려면 기본 사이트를 비활성화한다.

```sh
sudo rm -f /etc/nginx/sites-enabled/default
```

설정 문법을 확인한다.

```sh
sudo nginx -t
```

문제가 없으면 Nginx를 다시 로드한다.

```sh
sudo systemctl reload nginx
```

## 리버스 프록시 설정 파일 생성

프로젝트에 포함된 샘플 파일은 `deploy/nginx-redirect-server.conf`이다. 서버에서 직접 작성해도 되고, 저장소 파일을 복사해서 수정해도 된다.

복사 방식:

```sh
sudo cp deploy/nginx-redirect-server.conf /etc/nginx/sites-available/redirect-server
```

직접 작성 방식:

```sh
sudo vi /etc/nginx/sites-available/redirect-server
```

예시 설정:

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

`server_name`은 실제 도메인으로 바꾼다.

예:

```nginx
server_name my-domain.example.com;
```

## 사이트 활성화

`sites-available`에 만든 설정을 `sites-enabled`로 연결한다.

```sh
sudo ln -s /etc/nginx/sites-available/redirect-server /etc/nginx/sites-enabled/redirect-server
```

이미 같은 링크가 있다면 아래처럼 확인한다.

```sh
ls -l /etc/nginx/sites-enabled/
```

설정 문법을 검사한다.

```sh
sudo nginx -t
```

정상 예시:

```text
nginx: the configuration file /etc/nginx/nginx.conf syntax is ok
nginx: configuration file /etc/nginx/nginx.conf test is successful
```

Nginx를 다시 로드한다.

```sh
sudo systemctl reload nginx
```

## HTTP 동작 확인

먼저 서버 내부에서 도메인 없이 로컬 앱이 살아 있는지 확인한다.

```sh
curl -fsS http://127.0.0.1:3001/health
```

그 다음 Nginx를 통해 HTTP 도메인으로 확인한다.

```sh
curl -i http://go.example.com/health
```

정상이라면 `200 OK`와 아래 응답이 보여야 한다.

```json
{"status":"ok"}
```

도메인 DNS가 아직 적용되지 않았다면 서버 내부에서 Host 헤더로 먼저 확인할 수 있다.

```sh
curl -i -H 'Host: go.example.com' http://127.0.0.1/health
```

## HTTPS 인증서 발급

Let's Encrypt 인증서를 발급하려면 Certbot을 설치한다.

```sh
sudo apt update
sudo apt install -y certbot python3-certbot-nginx
```

인증서를 발급하고 Nginx 설정에 HTTPS를 자동 적용한다.

```sh
sudo certbot --nginx -d go.example.com
```

진행 중 이메일, 약관 동의, HTTP에서 HTTPS로 리다이렉트할지 여부를 묻는다. 운영 환경에서는 HTTP 요청을 HTTPS로 리다이렉트하는 옵션을 선택하는 것이 일반적이다.

발급 완료 후 설정 문법을 다시 확인한다.

```sh
sudo nginx -t
sudo systemctl reload nginx
```

HTTPS 응답 확인:

```sh
curl -i https://go.example.com/health
```

스모크 테스트:

```sh
BASE_URL=https://go.example.com ./scripts/smoke-test.sh
```

## 인증서 자동 갱신 확인

Certbot은 보통 systemd timer로 자동 갱신된다. 타이머 상태를 확인한다.

```sh
systemctl list-timers | grep certbot
```

갱신 dry-run 테스트:

```sh
sudo certbot renew --dry-run
```

이 명령이 성공하면 자동 갱신도 정상 동작할 가능성이 높다.

## 자주 쓰는 운영 명령

Nginx 상태 확인:

```sh
sudo systemctl status nginx
```

설정 문법 검사:

```sh
sudo nginx -t
```

설정 다시 로드:

```sh
sudo systemctl reload nginx
```

Nginx 재시작:

```sh
sudo systemctl restart nginx
```

접근 로그 확인:

```sh
sudo tail -f /var/log/nginx/access.log
```

에러 로그 확인:

```sh
sudo tail -f /var/log/nginx/error.log
```

현재 활성화된 사이트 확인:

```sh
ls -l /etc/nginx/sites-enabled/
```

## 문제 해결

### `curl http://127.0.0.1:3001/health`가 실패하는 경우

Nginx 문제가 아니라 `redirect-server` 실행 문제다. 먼저 앱 프로세스가 떠 있는지 확인한다.

```sh
ps aux | grep redirect-server
ps aux | grep 'node server.js'
```

systemd로 실행 중이라면 서비스 상태와 로그를 확인한다.

```sh
sudo systemctl status redirect-server
sudo journalctl -u redirect-server -n 100 --no-pager
```

### `nginx -t`가 실패하는 경우

설정 파일 문법 오류다. 에러 메시지에 표시된 파일과 줄 번호를 확인한다.

```sh
sudo nginx -t
```

자주 발생하는 원인:

- 세미콜론 누락
- 중괄호 누락
- 같은 `server_name`을 여러 파일에서 중복 선언
- `sites-enabled`에 깨진 심볼릭 링크 존재

### `502 Bad Gateway`가 발생하는 경우

Nginx는 떠 있지만 뒤의 앱으로 연결하지 못하는 상태다.

확인 순서:

```sh
curl -fsS http://127.0.0.1:3001/health
sudo tail -n 100 /var/log/nginx/error.log
sudo systemctl status redirect-server
sudo journalctl -u redirect-server -n 100 --no-pager
```

주요 원인:

- `redirect-server`가 실행 중이 아님
- 앱 포트가 `3001`이 아님
- Nginx `proxy_pass`가 다른 포트를 바라봄

### `certbot --nginx`가 실패하는 경우

먼저 HTTP 도메인 접근이 되어야 한다.

```sh
curl -i http://go.example.com/health
```

확인 항목:

- DNS A 레코드가 서버 IP를 가리키는지
- 공유기/방화벽에서 80, 443 포트가 열려 있는지
- 서버 UFW에서 `Nginx Full`이 허용되어 있는지
- Nginx `server_name`이 실제 도메인과 일치하는지

### HTTPS 접속은 되지만 스모크 테스트가 실패하는 경우

도메인과 앱은 연결됐지만 리다이렉트 정책 또는 응답 내용이 맞지 않는 상태다.

```sh
BASE_URL=https://go.example.com ./scripts/smoke-test.sh
```

추가 확인:

```sh
curl -i 'https://go.example.com/r?url=https%3A%2F%2Fwww.amazon.com%2Fdp%2FB08R283HC3'
curl -i 'https://go.example.com/r?url=https%3A%2F%2Fevil.example%2Fphishing'
```

정상 기준:

- 정상 Amazon URL은 `200`
- 허용되지 않은 URL은 `400`

## 완료 기준

- `curl -fsS http://127.0.0.1:3001/health`가 성공한다.
- `sudo nginx -t`가 성공한다.
- `curl -fsS http://go.example.com/health`가 성공한다.
- `sudo certbot --nginx -d go.example.com` 인증서 발급이 성공한다.
- `curl -fsS https://go.example.com/health`가 성공한다.
- `BASE_URL=https://go.example.com ./scripts/smoke-test.sh`가 통과한다.
