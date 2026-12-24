@echo off
REM Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
REM Software Licenciado exclusivamente para Grupo FixIT, Limitada.
REM Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

cd /d "%~dp0backend"

if not exist ".env" (
    echo [AVISO] Ficheiro backend\.env nao encontrado. Execute setup_windows.bat primeiro.
)

echo [BUILD] Compilando KeshVoucher Core API ^(kesh_server.exe^)...
go build -o kesh_server.exe ./cmd/server/...
if %errorlevel% neq 0 (
    echo [ERRO] Falha ao compilar o backend Go.
    pause
    exit /b %errorlevel%
)

echo [START] A iniciar KeshVoucher Core API em http://localhost:8080 ...
kesh_server.exe
pause
