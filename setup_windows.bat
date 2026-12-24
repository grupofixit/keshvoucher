@echo off
setlocal enabledelayedexpansion
REM Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
REM Software Licenciado exclusivamente para Grupo FixIT, Limitada.
REM Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

echo ==========================================================
echo    KESHVOUCHER -- SETUP NATIVO WINDOWS (.BAT)
echo           Propriedade: Grupo FixIT, Limitada
echo           Contacto: dev@grupofixit.co.mz
echo ==========================================================
echo.

cd /d "%~dp0"

echo [1/5] Verificando pre-requisitos nativos no Windows...
where go >nul 2>&1
if %errorlevel% neq 0 (
    echo   [AVISO] Go ^(Golang 1.22+^) nao detectado no PATH.
) else (
    for /f "delims=" %%v in ('go version') do echo   [OK] %%v
)

where node >nul 2>&1
if %errorlevel% neq 0 (
    echo   [AVISO] Node.js v20+ nao detectado no PATH.
) else (
    for /f "delims=" %%v in ('node -v') do echo   [OK] Node.js %%v
)

echo.
echo [2/5] Verificando base de dados PostgreSQL ^(localhost:5432^)...
if "%PGUSER%"=="" set PGUSER=postgres
if "%PGHOST%"=="" set PGHOST=localhost
if "%PGPORT%"=="" set PGPORT=5432
if "%PGPASSWORD%"=="" set PGPASSWORD=C@ded1234
set PGCONNECT_TIMEOUT=3

where psql >nul 2>&1
if %errorlevel%==0 (
    psql -w -U %PGUSER% -h %PGHOST% -p %PGPORT% -tAc "SELECT 1 FROM pg_database WHERE datname='keshvoucher_db';" | findstr "1" >nul 2>&1
    if %errorlevel%==0 (
        echo   [OK] Base de dados 'keshvoucher_db' ja existe.
    ) else (
        createdb -w -U %PGUSER% -h %PGHOST% -p %PGPORT% keshvoucher_db >nul 2>&1
        if %errorlevel%==0 (
            echo   [OK] Base de dados 'keshvoucher_db' criada com sucesso!
        ) else (
            echo   [INFO] Crie a base de dados 'keshvoucher_db' manualmente caso necessario.
        )
    )
) else (
    echo   [INFO] Utilitario psql nao encontrado no PATH.
)

echo.
echo [3/5] Configurando ficheiros de ambiente ^(.env / .env.local^)...
if not exist "backend\.env" (
    (
        echo # Copyright ^(c^) Grupo FixIT, Limitada. Todos os direitos reservados.
        echo # Contacto: dev@grupofixit.co.mz ^| Produto: KeshVoucher
        echo SERVER_PORT=8080
        echo SERVER_ENV=development
        echo VOUCHER_SECRET_KEY=fixit_kesh_secret_master_key_2026_super_secure_98471
        echo JWT_SECRET=fixit_jwt_access_token_secret_random_hex_32_chars_now
        echo DB_HOST=localhost
        echo DB_PORT=5432
        echo DB_USER=postgres
        echo DB_PASSWORD=C@ded1234
        echo DB_NAME=keshvoucher_db
        echo DB_SSLMODE=disable
        echo REDIS_HOST=localhost
        echo REDIS_PORT=6379
        echo REDIS_PASSWORD=
        echo DEFAULT_COMMISSION_BPS=100
    ) > "backend\.env"
    echo   [+] Criado backend\.env.
) else (
    echo   [*] Ficheiro backend\.env ja existente.
)

if not exist "web-portal\.env.local" (
    (
        echo # Copyright ^(c^) Grupo FixIT, Limitada. Todos os direitos reservados.
        echo # Contacto: dev@grupofixit.co.mz ^| Produto: KeshVoucher Portal
        echo NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1
        echo NEXT_PUBLIC_DEFAULT_CURRENCY=MT
        echo NEXT_PUBLIC_APP_NAME=KeshVoucher Portal
        echo NEXT_PUBLIC_DEMO_MERCHANT_PK=pk_live_kesh_elephantbet_demo_key_991823
    ) > "web-portal\.env.local"
    echo   [+] Criado web-portal\.env.local.
) else (
    echo   [*] Ficheiro web-portal\.env.local ja existente.
)

echo.
echo [4/5] Instalando dependencias Go e Node.js...
pushd backend
call go mod download
popd

if not exist "sdk-js\node_modules" (
    pushd sdk-js
    call npm install
    popd
)

if not exist "web-portal\node_modules" (
    pushd web-portal
    call npm install
    popd
)

echo.
echo [5/5] Setup concluido com sucesso!
echo ----------------------------------------------------------
echo Instrucoes de Inicializacao:
echo  1. Terminal 1: start_backend.bat  ^(API Go em http://localhost:8080^)
echo  2. Terminal 2: start_portal.bat   ^(Portal Next.js em http://localhost:3000^)
echo ----------------------------------------------------------
pause
