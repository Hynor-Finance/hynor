# Creates a "Hynor" shortcut on the Desktop that starts the install and opens
# the dashboard. Run it again after moving the install folder.
#
#   powershell -ExecutionPolicy Bypass -File scripts\criar-atalho.ps1

$repo = (Resolve-Path (Join-Path $PSScriptRoot "..")).Path
$launcher = Join-Path $repo "scripts\atalho\abrir-hynor.ps1"

# An install started with `docker compose -p <name>` keeps that name: the
# shortcut must bring up the same project (and volume), never a new one.
$project = ""
if (Get-Command docker -ErrorAction SilentlyContinue) {
  docker info *> $null
  if ($LASTEXITCODE -eq 0) {
    $found = docker ps -a --filter "label=com.docker.compose.project.working_dir=$repo" --format '{{.Label "com.docker.compose.project"}}' | Select-Object -First 1
    if ($found -and $found -ne "hynor") { $project = $found }
  }
}

$arguments = "-NoProfile -WindowStyle Hidden -ExecutionPolicy Bypass -File `"$launcher`" -HynorDir `"$repo`""
if ($project) { $arguments += " -Project `"$project`"" }

$path = Join-Path ([Environment]::GetFolderPath("Desktop")) "Hynor.lnk"
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($path)
$shortcut.TargetPath = Join-Path $env:SystemRoot "System32\WindowsPowerShell\v1.0\powershell.exe"
$shortcut.Arguments = $arguments
$shortcut.WorkingDirectory = $repo
$shortcut.IconLocation = (Join-Path $repo "scripts\atalho\hynor.ico") + ",0"
$shortcut.WindowStyle = 7
$shortcut.Description = "Abrir o Hynor"
$shortcut.Save()

Write-Host "Pronto: o atalho Hynor está na Área de Trabalho. Clique com o botão direito para fixar na barra de tarefas."
