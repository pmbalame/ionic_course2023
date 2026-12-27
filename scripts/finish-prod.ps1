# Stay+ — finishes the PRODUCTION setup in one go (Windows PowerShell).
#
#   powershell -ExecutionPolicy Bypass -File scripts\finish-prod.ps1
#
# Before: in the Firebase console, the project has the Blaze plan, a Realtime
# Database and Authentication (e-mail + Google). See docs/PRODUCAO-FIREBASE.md.
#
# Steps (each one is checked; it stops with a clear message if one fails):
#   1. Firebase CLI signed in, project found, database exists
#   2. App connected to the project      (scripts/setup-prod.js --apply)
#   3. Function secrets                  (asks only for the missing ones; answer "none" if you do not have it)
#   4. Database rules                    (scripts/build-rules.py)
#   5. Production build of the site      (ng build --configuration production)
#   6. Deploy                            (database rules, functions, site)
# It deletes nothing and never touches the database data. Safe to run again.

$ErrorActionPreference = 'Stop'
Set-Location (Join-Path $PSScriptRoot '..')

function Step($n, $text) { Write-Host "`n[$n/6] $text" -ForegroundColor Cyan }
function Fail($text) { Write-Host "`nX $text`n" -ForegroundColor Red; exit 1 }
function Ok($text) { Write-Host "  ok  $text" -ForegroundColor Green }

$P = (Get-Content .firebaserc -Raw | ConvertFrom-Json).projects.prod
if (-not $P) { Fail 'Falta o alias "prod" em .firebaserc.' }
$console = "https://console.firebase.google.com/project/$P"
Write-Host "Stay+ produção: projecto $P" -ForegroundColor Yellow

# ---------------------------------------------------------------- 1
Step 1 'Firebase CLI, sessão, projecto e base de dados'
if (-not (Get-Command firebase -ErrorAction SilentlyContinue)) { Fail 'Instale o Firebase CLI: npm install -g firebase-tools  e depois: firebase login' }
$list = firebase projects:list --json 2>$null | Out-String | ConvertFrom-Json
if (-not $list -or $list.status -ne 'success') { Fail 'Sem sessão. Corra: firebase login' }
if (-not ($list.result | Where-Object { $_.projectId -eq $P })) { Fail "O projecto $P não aparece nesta conta. Entre com a conta certa: firebase logout ; firebase login" }
Ok "projecto $P"
$db = firebase database:instances:list --project $P --json 2>$null | Out-String | ConvertFrom-Json
if (-not $db -or $db.status -ne 'success' -or -not $db.result) {
  Fail "A Realtime Database ainda não existe. Crie-a em $console/database (região us-central1, modo bloqueado) e corra de novo."
}
$dbUrl = ($db.result | Select-Object -First 1).databaseUrl
Ok "base de dados $dbUrl"

# ---------------------------------------------------------------- 2
Step 2 'Ligar a app ao projecto'
$env:STAYPLUS_FINISH = '1'
if ($dbUrl) { node scripts/setup-prod.js --apply --db $dbUrl } else { node scripts/setup-prod.js --apply }
if ($LASTEXITCODE -ne 0) { Fail 'setup-prod.js falhou (veja a mensagem acima).' }

# ---------------------------------------------------------------- 3
Step 3 'Segredos das funções (só pede os que faltam; responda none se ainda não tiver)'
$secrets = 'E2PAYMENTS_CLIENT_ID', 'E2PAYMENTS_CLIENT_SECRET', 'E2PAYMENTS_MPESA_WALLET', 'E2PAYMENTS_EMOLA_WALLET',
           'PAYSUITE_TOKEN', 'PAYSUITE_WEBHOOK_SECRET', 'BASICPHONE_TOKEN', 'SMS_SEND_URL', 'SMS_SEND_KEY'
foreach ($s in $secrets) {
  firebase functions:secrets:describe $s --project $P *> $null
  if ($LASTEXITCODE -eq 0) { Ok "$s (já existe)"; continue }
  Write-Host "  -> $s" -ForegroundColor Yellow
  firebase functions:secrets:set $s --project $P
  if ($LASTEXITCODE -ne 0) {
    Fail "Não consegui gravar $s. Se a mensagem falar de billing/Blaze, active o plano Blaze em $console/usage/details e corra de novo."
  }
}

# ---------------------------------------------------------------- 4
Step 4 'Regras da base de dados'
$py = @('python', 'python3', 'py') | Where-Object { Get-Command $_ -ErrorAction SilentlyContinue } | Select-Object -First 1
if (-not $py) { Fail 'Python não encontrado. Instale em python.org (marque "Add to PATH") e corra de novo.' }
& $py scripts/build-rules.py
if ($LASTEXITCODE -ne 0) { Fail 'build-rules.py falhou.' }
Ok 'database.rules.json'

# ---------------------------------------------------------------- 5
Step 5 'Build de produção do site'
npm install --no-audit --no-fund | Out-Null
Push-Location functions; npm install --no-audit --no-fund | Out-Null; Pop-Location
npx ng build --configuration production
if ($LASTEXITCODE -ne 0) { Fail 'O build falhou (veja o erro acima).' }
$cfg = Get-Content src/environments/environment.prod.ts -Raw
if ($cfg -notmatch "projectId:\s*'$P'") { Fail "environment.prod.ts não aponta para $P." }
Ok "www/ (aponta para $P)"

# ---------------------------------------------------------------- 6
Step 6 'Publicar regras, funções e site'
firebase deploy --project $P --only database,functions,hosting
if ($LASTEXITCODE -ne 0) {
  Fail "A publicação falhou. Causas comuns: plano Blaze não activo ($console/usage/details) ou APIs a activar (corra de novo e responda sim)."
}

Write-Host "`nFeito! Site: https://$P.web.app" -ForegroundColor Green
Write-Host @"

Falta só ficar administrador:
  1. Abra https://$P.web.app e crie a sua conta (ou entre com Google).
  2. $console/authentication/users  -> copie o seu UID.
  3. $console/database  -> + -> chave roles -> dentro: o seu UID = "admin"
  4. Saia e entre de novo; a área de administração fica em https://$P.web.app/admin

Guarde no GitHub as chaves de produção (são públicas por natureza):
  git add src/environments/environment.prod.ts android/app/google-services.json
  git commit -m "Production keys ($P)"
  git push
"@
