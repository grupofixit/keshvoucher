# Guia de Deploy em Produção — AlmaLinux + cPanel (systemd + Apache Proxy)

Este guia documenta a arquitetura validada em produção para hospedar o **KeshVoucher** (Backend Go + Frontend Next.js) num servidor **AlmaLinux 9/10** com **cPanel / EasyApache 4**, mantendo o repositório unificado em `/opt/keshvoucher`.

---

## 1. Arquitetura em Produção

| Serviço | Caminho | Porta Interna | Domínio Público (HTTPS via Apache Proxy) | Gestor |
| :--- | :--- | :--- | :--- | :--- |
| **Core API (Go)** | `/opt/keshvoucher/backend` | `127.0.0.1:9000` | `https://api.kesh.grupofixit.co.mz` | `systemd` (`keshvoucher-backend`) |
| **Web Portal (Next.js)** | `/opt/keshvoucher/web-portal` | `127.0.0.1:3000` | `https://kesh.grupofixit.co.mz` | `systemd` (`keshvoucher-frontend`) |
| **PostgreSQL 16** | Localhost | `127.0.0.1:5432` | Privado (local) | `postgresql.service` |
| **Redis / Valkey** | Localhost | `127.0.0.1:6379` | Privado (local) | `valkey.service` ou `redis.service` |

> [!IMPORTANT]
> Não é necessário usar o *Setup Node.js App* (Passenger) do cPanel. Ambos os serviços correm autonomamente via `systemd` e o Apache do cPanel atua apenas como **Reverse Proxy HTTPS** (mantendo `/.well-known/` livre para renovação do AutoSSL).

---

## 2. Pré-requisitos do Servidor (AlmaLinux)

```bash
# 1. Fuso horário de Moçambique (UTC+2 / CAT)
sudo timedatectl set-timezone Africa/Maputo

# 2. Dependências base: Git, Go 1.22+, PostgreSQL + contrib (uuid-ossp), Valkey/Redis
sudo dnf install -y git golang postgresql-contrib
sudo dnf install -y valkey 2>/dev/null || sudo dnf install -y redis
sudo systemctl enable --now valkey 2>/dev/null || sudo systemctl enable --now redis
```

### Permissões PostgreSQL 16 (cPanel)
Quando a base de dados pertence a uma conta cPanel (ex.: `grupofixitcomz_keshvoucher` / `grupofixitcomz_ksh`):

```bash
# Permitir ligação local IPv4 e peer para o user de sistema postgres
PG_HBA=/var/lib/pgsql/data/pg_hba.conf
sudo sed -i '1i local   all             postgres                                peer' "$PG_HBA"
grep -q '127.0.0.1/32.*scram-sha-256' "$PG_HBA" || \
  echo "host    all             all             127.0.0.1/32            scram-sha-256" | sudo tee -a "$PG_HBA"
sudo systemctl reload postgresql

# Criar extensão uuid-ossp, roles do núcleo contabilístico e permissões no schema public
su - postgres -c "psql -d grupofixitcomz_keshvoucher -c '
  CREATE EXTENSION IF NOT EXISTS \"uuid-ossp\";
  DO \$\$ BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '\''kesh_owner'\'') THEN CREATE ROLE kesh_owner NOLOGIN; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = '\''kesh_app'\'') THEN CREATE ROLE kesh_app NOLOGIN; END IF;
  END \$\$;
  ALTER SCHEMA public OWNER TO grupofixitcomz_ksh;
  GRANT ALL ON SCHEMA public TO grupofixitcomz_ksh, kesh_owner;
  GRANT USAGE ON SCHEMA public TO kesh_app;
  GRANT kesh_owner TO grupofixitcomz_ksh;
  ALTER USER grupofixitcomz_ksh WITH CREATEROLE;
'"
```

---

## 3. Configuração do Backend (`/opt/keshvoucher/backend`)

### A. Ficheiro `.env`
```bash
VKEY=$(openssl rand -hex 32)
JKEY=$(openssl rand -hex 32)

cat << EOF | sudo tee /opt/keshvoucher/backend/.env
SERVER_PORT=9000
SERVER_ENV=production
VOUCHER_SECRET_KEY=$VKEY
JWT_SECRET=$JKEY
DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=grupofixitcomz_ksh
DB_PASSWORD=SUA_SENHA_URL_ENCODED
DB_NAME=grupofixitcomz_keshvoucher
DB_SSLMODE=disable
REDIS_HOST=127.0.0.1
REDIS_PORT=6379
REDIS_PASSWORD=
DEFAULT_COMMISSION_BPS=100
ALLOWED_ORIGINS=https://kesh.grupofixit.co.mz,http://localhost:3000
EOF

sudo chmod 600 /opt/keshvoucher/backend/.env
```
> [!NOTE]
> Se `DB_PASSWORD` contiver caracteres especiais (`&`, `^`, `;`, `@`, `#`, `%`), codifique-os em *URL-encoding* (ex.: `&` → `%26`, `^` → `%5E`, `;` → `%3B`).

### B. Compilação e Serviço `systemd`
```bash
cd /opt/keshvoucher/backend
go build -o /opt/keshvoucher/backend/kesh_server ./cmd/server/...

cat << 'EOF' | sudo tee /etc/systemd/system/keshvoucher-backend.service
[Unit]
Description=KeshVoucher Core API (Go)
After=network.target postgresql.service valkey.service redis.service
Wants=postgresql.service

[Service]
Type=simple
WorkingDirectory=/opt/keshvoucher/backend
EnvironmentFile=/opt/keshvoucher/backend/.env
ExecStart=/opt/keshvoucher/backend/kesh_server
Restart=always
RestartSec=3
LimitNOFILE=65535

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now keshvoucher-backend
```

---

## 4. Configuração do Frontend (`/opt/keshvoucher/web-portal`)

### A. `.env.production`, `server.js` e Build
Use o binário real do Node 24 (`/opt/alt/alt-nodejs24/root/usr/bin`) em vez do wrapper `nodevenv` do cPanel:

```bash
cd /opt/keshvoucher/web-portal
echo 'NEXT_PUBLIC_API_URL=https://api.kesh.grupofixit.co.mz' > .env.production

cat << 'EOF' > /opt/keshvoucher/web-portal/server.js
const http = require('http');
const next = require('next');

const port = parseInt(process.env.PORT || '3000', 10);
const app = next({ dev: false });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  http.createServer((req, res) => {
    handle(req, res);
  }).listen(port, '127.0.0.1', () => {
    console.log(`> KeshVoucher Web Portal pronto na porta ${port}`);
  });
});
EOF

export PATH="/opt/alt/alt-nodejs24/root/usr/bin:$PATH"
npm install --no-audit --no-fund
npm run build
```

### B. Serviço `systemd`
```bash
cat << 'EOF' | sudo tee /etc/systemd/system/keshvoucher-frontend.service
[Unit]
Description=KeshVoucher Web Portal (Next.js)
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/keshvoucher/web-portal
Environment=PORT=3000
Environment=NODE_ENV=production
ExecStart=/opt/alt/alt-nodejs24/root/usr/bin/node /opt/keshvoucher/web-portal/server.js
Restart=always
RestartSec=3

[Install]
WantedBy=multi-user.target
EOF

sudo systemctl daemon-reload
sudo systemctl enable --now keshvoucher-frontend
```

---

## 5. Proxy Reverso Apache (cPanel EasyApache 4)

```bash
# Backend: api.kesh.grupofixit.co.mz -> 127.0.0.1:9000
sudo mkdir -p /etc/apache2/conf.d/userdata/{std,ssl}/2_4/grupofixitcomz/api.kesh.grupofixit.co.mz
cat << 'EOF' | sudo tee /etc/apache2/conf.d/userdata/ssl/2_4/grupofixitcomz/api.kesh.grupofixit.co.mz/proxy.conf \
  /etc/apache2/conf.d/userdata/std/2_4/grupofixitcomz/api.kesh.grupofixit.co.mz/proxy.conf
ProxyPreserveHost On
ProxyRequests Off
ProxyPass /.well-known/ !
ProxyPass / http://127.0.0.1:9000/
ProxyPassReverse / http://127.0.0.1:9000/
EOF

# Frontend: kesh.grupofixit.co.mz -> 127.0.0.1:3000
sudo mkdir -p /etc/apache2/conf.d/userdata/{std,ssl}/2_4/grupofixitcomz/kesh.grupofixit.co.mz
cat << 'EOF' | sudo tee /etc/apache2/conf.d/userdata/ssl/2_4/grupofixitcomz/kesh.grupofixit.co.mz/proxy.conf \
  /etc/apache2/conf.d/userdata/std/2_4/grupofixitcomz/kesh.grupofixit.co.mz/proxy.conf
ProxyPreserveHost On
ProxyRequests Off
ProxyPass /.well-known/ !
ProxyPass / http://127.0.0.1:3000/
ProxyPassReverse / http://127.0.0.1:3000/
EOF

sudo /scripts/rebuildhttpdconf
sudo /scripts/restartsrv_httpd
```

---

## 6. Criar o Primeiro `SUPER_ADMIN` em Produção

Em produção (`SERVER_ENV=production`), nenhum utilizador de demonstração é criado automaticamente. Para criar o primeiro administrador:

```bash
curl -s -X POST http://127.0.0.1:9000/api/v1/auth/register \
  -H "Content-Type: application/json" \
  -d '{"full_name":"Admin Principal","username":"superadmin","email":"admin@grupofixit.co.mz","phone_number":"+258841234567","password":"SuaSenhaForte@2026","role":"CONSUMER"}'

su - postgres -c "psql -d grupofixitcomz_keshvoucher -c \"UPDATE users SET role = 'SUPER_ADMIN', status = 'ACTIVE', review_status = 'APPROVED' WHERE phone_number = '+258841234567';\""
```

---

## 7. Script de Atualização Contínua (`/opt/keshvoucher/deploy.sh`)

```bash
cat << 'EOF' | sudo tee /opt/keshvoucher/deploy.sh
#!/bin/bash
set -e
export PATH="/opt/alt/alt-nodejs24/root/usr/bin:$PATH"

cd /opt/keshvoucher && git pull origin main

cd /opt/keshvoucher/backend
go build -o kesh_server ./cmd/server/...
systemctl restart keshvoucher-backend

cd /opt/keshvoucher/web-portal
npm install --no-audit --no-fund
npm run build
systemctl restart keshvoucher-frontend

echo "Deploy concluído com sucesso!"
EOF
sudo chmod +x /opt/keshvoucher/deploy.sh
```

Para atualizar o servidor após cada `git push`:
```bash
/opt/keshvoucher/deploy.sh
```
