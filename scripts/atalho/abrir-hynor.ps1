# Opens the Hynor dashboard on Windows: starts Docker Desktop if needed, brings
# the install up and opens the browser once the dashboard answers. Used by the
# desktop shortcut that `scripts/criar-atalho.ps1` creates.
param(
  [string]$HynorDir = (Resolve-Path (Join-Path $PSScriptRoot "..\..")).Path,
  [string]$Project = ""
)

Add-Type -AssemblyName System.Windows.Forms
function Fail([string]$Message) {
  [System.Windows.Forms.MessageBox]::Show($Message, "Hynor", "OK", "Warning") | Out-Null
  exit 1
}

if (-not (Test-Path $HynorDir)) { Fail "Não achei a instalação em $HynorDir. Rode scripts\criar-atalho.ps1 de novo." }
Set-Location $HynorDir
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) { Fail "O Docker não está instalado." }

# The address the browser must use is APP_URL, exactly.
$url = "http://localhost:3000"
if (Test-Path ".env") {
  $line = Get-Content ".env" | Where-Object { $_ -match '^APP_URL=' } | Select-Object -Last 1
  if ($line) { $url = ($line -replace '^APP_URL=', '').Trim().Trim('"', "'") }
}

function DockerUp { docker info *> $null; return $LASTEXITCODE -eq 0 }

if (-not (DockerUp)) {
  $desktop = Join-Path $env:ProgramFiles "Docker\Docker\Docker Desktop.exe"
  if (-not (Test-Path $desktop)) { Fail "Não achei o Docker Desktop. Abra o Docker e tente de novo." }
  Start-Process $desktop
  for ($i = 0; $i -lt 90 -and -not (DockerUp); $i++) { Start-Sleep -Seconds 2 }
  if (-not (DockerUp)) { Fail "O Docker não respondeu. Abra o Docker e tente de novo." }
}

$compose = @("compose")
if ($Project) { $compose += @("-p", $Project) }
docker @compose up -d *> $null
if ($LASTEXITCODE -ne 0) { Fail "O Docker não conseguiu subir o Hynor. Rode 'docker compose up -d' na pasta $HynorDir para ver o erro." }

for ($i = 0; $i -lt 60; $i++) {
  try { Invoke-WebRequest -Uri $url -UseBasicParsing -MaximumRedirection 0 -TimeoutSec 2 *> $null; break }
  catch { if ($_.Exception.Response) { break } }
  Start-Sleep -Seconds 1
}

Start-Process $url
