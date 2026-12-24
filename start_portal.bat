@echo off
REM Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
REM Software Licenciado exclusivamente para Grupo FixIT, Limitada.
REM Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

cd /d "%~dp0web-portal"

if not exist "node_modules" (
    echo [SETUP] A instalar dependencias do Web Portal...
    call npm install
    if %errorlevel% neq 0 (
        echo [ERRO] Falha ao instalar dependencias do Web Portal.
        pause
        exit /b %errorlevel%
    )
)

echo [START] A iniciar KeshVoucher Web Portal em http://localhost:3000 ...
call npm run dev
pause
