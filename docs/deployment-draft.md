# Deployment Draft

## Summary

This draft deploys the redirect server on a Linux mini PC as a Node.js service behind Nginx and Let's Encrypt HTTPS.

Deployment defaults:

- Runtime: Node.js LTS
- App directory: `/opt/redirect-server`
- Service user: `redirect`
- Internal app port: `3000`
- Public domain: configured as `BASE_URL`, for example `https://go.example.com`
- Reverse proxy: Nginx
- TLS: Certbot with Let's Encrypt

## Server Preparation

Install baseline packages:

```sh
sudo apt update
sudo apt install -y nodejs npm nginx certbot python3-certbot-nginx
```

Create a dedicated user and app directory:

```sh
sudo useradd --system --home /opt/redirect-server --shell /usr/sbin/nologin redirect
sudo mkdir -p /opt/redirect-server
sudo chown redirect:redirect /opt/redirect-server
```

Deploy the application files into `/opt/redirect-server`, then install production dependencies:

```sh
cd /opt/redirect-server
sudo -u redirect npm ci --omit=dev
```

## Environment File

Create `/etc/redirect-server.env`:

```sh
PORT=3000
BASE_URL=https://go.example.com
ALLOWED_HOSTS=amazon.com,www.amazon.com
FALLBACK_DELAY_MS=1200
RATE_LIMIT_WINDOW_MS=60000
RATE_LIMIT_MAX=120
LOG_LEVEL=info
NODE_ENV=production
```

Protect the environment file:

```sh
sudo chown root:redirect /etc/redirect-server.env
sudo chmod 640 /etc/redirect-server.env
```

## systemd Service

Create `/etc/systemd/system/redirect-server.service`:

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

Enable and start:

```sh
sudo systemctl daemon-reload
sudo systemctl enable --now redirect-server
sudo systemctl status redirect-server
```

## Nginx Reverse Proxy

Create `/etc/nginx/sites-available/redirect-server`:

```nginx
server {
    listen 80;
    server_name go.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

Enable the site:

```sh
sudo ln -s /etc/nginx/sites-available/redirect-server /etc/nginx/sites-enabled/redirect-server
sudo nginx -t
sudo systemctl reload nginx
```

Issue HTTPS certificate:

```sh
sudo certbot --nginx -d go.example.com
```

After Certbot completes, verify the final public endpoints:

```sh
curl -i https://go.example.com/health
curl -i 'https://go.example.com/r?url=https%3A%2F%2Fwww.amazon.com%2Fdp%2FB08R283HC3'
```

## Firewall

Allow only SSH, HTTP, and HTTPS from outside:

```sh
sudo ufw allow OpenSSH
sudo ufw allow 'Nginx Full'
sudo ufw enable
sudo ufw status
```

## Deployment Acceptance

- `systemctl status redirect-server` is active.
- `https://<domain>/health` returns success.
- `https://<domain>/r?url=<encoded-amazon-url>` returns redirect HTML.
- Nginx serves HTTPS with a valid certificate.
- The app is not directly exposed except through local port `3000`.
