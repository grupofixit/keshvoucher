@echo off
REM Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
REM Software Licenciado exclusivamente para Grupo FixIT, Limitada.
REM Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

cd /d "%~dp0web-portal"
echo [START] A iniciar KeshVoucher Web Portal em http://localhost:3000 ...
npm run dev
pause
