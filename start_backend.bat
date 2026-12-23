@echo off
REM Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
REM Software Licenciado exclusivamente para Grupo FixIT, Limitada.
REM Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

cd /d "%~dp0backend"
if not exist "kesh_server.exe" (
    echo [BUILD] Compilando backend Go...
    go build -o kesh_server.exe ./cmd/server
)
echo [START] A iniciar KeshVoucher Core API em http://localhost:8080 ...
kesh_server.exe
pause
