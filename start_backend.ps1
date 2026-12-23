# Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
# Software Licenciado exclusivamente para Grupo FixIT, Limitada.
# Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher

Write-Host "Iniciando Backend KeshVoucher na porta 8080..." -ForegroundColor Cyan
Set-Location backend
if (Test-Path ".\kesh_server.exe") {
    .\kesh_server.exe
} else {
    go run cmd/server/main.go
}
