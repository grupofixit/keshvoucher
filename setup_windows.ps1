# Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.
# Software Licenciado exclusivamente para Grupo FixIT, Limitada.
# Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher (Moeda Virtual Kesh)

Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host "   KESHVOUCHER -- SISTEMA DE VOUCHERS E MOEDA VIRTUAL KESH  " -ForegroundColor Yellow
Write-Host "          Propriedade: Grupo FixIT, Limitada              " -ForegroundColor Green
Write-Host "          Contacto: dev@grupofixit.co.mz                   " -ForegroundColor White
Write-Host "==========================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Verificacao de Ambiente Windows Nativo
Write-Host "[1/6] Verificando pre-requisitos nativos no Windows..." -ForegroundColor Cyan

# Go
try {
    $goVer = go version
    Write-Host "  [OK] Go instalado: $goVer" -ForegroundColor Green
} catch {
    Write-Host "  [AVISO] Go (Golang 1.22+) nao detectado no PATH." -ForegroundColor Yellow
}

# Node.js
try {
    $nodeVer = node -v
    Write-Host "  [OK] Node.js instalado: $nodeVer" -ForegroundColor Green
} catch {
    Write-Host "  [AVISO] Node.js v20+ nao detectado no PATH." -ForegroundColor Yellow
}

# PostgreSQL
$pgUser = if ($env:PGUSER) { $env:PGUSER } else { "postgres" }
$pgHost = if ($env:PGHOST) { $env:PGHOST } else { "localhost" }
$pgPort = if ($env:PGPORT) { $env:PGPORT } else { "5432" }
$pgDb   = "keshvoucher_db"
$pgPass = if ($env:PGPASSWORD) { $env:PGPASSWORD } else { "C@ded1234" }

$targetAddr = "${pgHost}:${pgPort}"
Write-Host "  [..] Testando conectividade com PostgreSQL em $targetAddr..." -ForegroundColor Gray
$env:PGPASSWORD = $pgPass
$env:PGCONNECT_TIMEOUT = "3"

$dbExists = $false
try {
    $sqlCmd = "SELECT 1 FROM pg_database WHERE datname='$pgDb';"
    $checkDb = psql -w -U $pgUser -h $pgHost -p $pgPort -tAc $sqlCmd 2>$null
    if ($checkDb -like "*1*") {
        $dbExists = $true
        Write-Host "  [OK] Base de dados '$pgDb' ja existe no PostgreSQL." -ForegroundColor Green
    }
} catch {
    Write-Host "  [INFO] Utilitario psql nao encontrado no PATH ou servico a iniciar." -ForegroundColor Yellow
}

if (-not $dbExists) {
    try {
        createdb -w -U $pgUser -h $pgHost -p $pgPort $pgDb 2>$null
        if ($LASTEXITCODE -eq 0) {
            Write-Host "  [OK] Base de dados '$pgDb' criada com sucesso!" -ForegroundColor Green
            $dbExists = $true
        }
    } catch {
        Write-Host "  [INFO] Crie a base de dados '$pgDb' manualmente no pgAdmin 4 caso necessario." -ForegroundColor Yellow
    }
}

# 2. Estrutura de Pastas
Write-Host ""
Write-Host "[2/6] Validando estrutura de pastas do projeto..." -ForegroundColor Cyan
$folders = @("backend", "sdk-js", "web-portal", "docs")
foreach ($f in $folders) {
    if (-not (Test-Path -Path $f)) {
        New-Item -ItemType Directory -Path $f | Out-Null
        Write-Host "  [+] Criada pasta: $f" -ForegroundColor Green
    } else {
        Write-Host "  [*] Pasta ja existe: $f" -ForegroundColor DarkGray
    }
}

# 3. Ficheiro .env para o Backend
Write-Host ""
Write-Host "[3/6] Configurando ficheiro de ambiente do Backend (/backend/.env)..." -ForegroundColor Cyan
$backendEnvPath = "backend\.env"
if (-not (Test-Path -Path $backendEnvPath)) {
    $envLines = @(
        "# Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.",
        "# Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher",
        "SERVER_PORT=8080",
        "SERVER_ENV=development",
        "VOUCHER_SECRET_KEY=fixit_kesh_secret_master_key_2026_super_secure_98471",
        "JWT_SECRET=fixit_jwt_access_token_secret_random_hex_32_chars_now",
        "DB_HOST=localhost",
        "DB_PORT=5432",
        "DB_USER=postgres",
        "DB_PASSWORD=C@ded1234",
        "DB_NAME=keshvoucher_db",
        "DB_SSLMODE=disable",
        "REDIS_HOST=localhost",
        "REDIS_PORT=6379",
        "REDIS_PASSWORD=",
        "DEFAULT_COMMISSION_BPS=100"
    )
    [System.IO.File]::WriteAllLines((Join-Path (Get-Location) $backendEnvPath), $envLines)
    Write-Host "  [+] Criado $backendEnvPath." -ForegroundColor Green
} else {
    Write-Host "  [*] Ficheiro $backendEnvPath ja existente." -ForegroundColor DarkGray
}

# 4. Ficheiro .env.local para o Web Portal
Write-Host ""
Write-Host "[4/6] Configurando ficheiro de ambiente do Web Portal (/web-portal/.env.local)..." -ForegroundColor Cyan
$portalEnvPath = "web-portal\.env.local"
if (-not (Test-Path -Path $portalEnvPath)) {
    $portalEnvLines = @(
        "# Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.",
        "# Contacto: dev@grupofixit.co.mz | Produto: KeshVoucher Portal",
        "NEXT_PUBLIC_API_URL=http://localhost:8080/api/v1",
        "NEXT_PUBLIC_DEFAULT_CURRENCY=MZN",
        "NEXT_PUBLIC_APP_NAME=KeshVoucher Portal",
        "NEXT_PUBLIC_DEMO_MERCHANT_PK=pk_live_kesh_elephantbet_demo_key_991823"
    )
    [System.IO.File]::WriteAllLines((Join-Path (Get-Location) $portalEnvPath), $portalEnvLines)
    Write-Host "  [+] Criado $portalEnvPath." -ForegroundColor Green
} else {
    Write-Host "  [*] Ficheiro $portalEnvPath ja existente." -ForegroundColor DarkGray
}

# 5. Criar Scripts de Execucao
Write-Host ""
Write-Host "[5/6] Gerando scripts de inicializacao rapida (start_backend.ps1 e start_portal.ps1)..." -ForegroundColor Cyan

$backendScriptLines = @(
    "# Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.",
    "Write-Host 'Iniciando Backend KeshVoucher na porta 8080...' -ForegroundColor Cyan",
    "Set-Location backend",
    "go run cmd/server/main.go"
)
[System.IO.File]::WriteAllLines((Join-Path (Get-Location) "start_backend.ps1"), $backendScriptLines)

$portalScriptLines = @(
    "# Copyright (c) Grupo FixIT, Limitada. Todos os direitos reservados.",
    "Write-Host 'Iniciando Portal Web & Simuladores Next.js...' -ForegroundColor Green",
    "Set-Location web-portal",
    "npm run dev"
)
[System.IO.File]::WriteAllLines((Join-Path (Get-Location) "start_portal.ps1"), $portalScriptLines)

Write-Host "  [+] Criados start_backend.ps1 e start_portal.ps1." -ForegroundColor Green

# 6. Conclusao
Write-Host ""
Write-Host "[6/6] Configuracao concluida com sucesso!" -ForegroundColor Green
Write-Host "----------------------------------------------------------" -ForegroundColor Yellow
Write-Host "Instrucoes de Inicializacao:" -ForegroundColor Cyan
Write-Host " 1. Terminal 1: .\start_backend.ps1  (Inicia a API REST Go em http://localhost:8080)" -ForegroundColor White
Write-Host " 2. Terminal 2: .\start_portal.ps1   (Inicia Next.js em http://localhost:3000)" -ForegroundColor White
Write-Host "----------------------------------------------------------" -ForegroundColor Yellow
