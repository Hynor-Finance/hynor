#!/usr/bin/env bash
# Creates a "Hynor" shortcut that starts the install and opens the dashboard.
#   macOS: Hynor.app on the Desktop (drag it to the Dock if you like)
#   Linux: Hynor in the applications menu, and on the Desktop when there is one
# Run it again after moving the install folder.
set -euo pipefail

repo="$(cd "$(dirname "$0")/.." && pwd)"
launcher="$repo/scripts/atalho/abrir-hynor.sh"
chmod +x "$launcher"

# An install started with `docker compose -p <name>` keeps that name: the
# shortcut must bring up the same project (and volume), never a new one.
project=""
if command -v docker >/dev/null 2>&1 && docker info >/dev/null 2>&1; then
  project="$(docker ps -a --filter "label=com.docker.compose.project.working_dir=$repo" \
    --format '{{.Label "com.docker.compose.project"}}' | head -n 1)"
fi
[ "$project" = "hynor" ] && project=""   # the default, from docker-compose.yml

if [ "$(uname)" = "Darwin" ]; then
  # An AppleScript applet: a real, signed executable, which Gatekeeper accepts.
  # Built in a temporary folder, because a Desktop synced with iCloud adds
  # attributes that block code signing; copied to the Desktop at the end.
  as_string() { local v="${1//\\/\\\\}"; printf '"%s"' "${v//\"/\\\"}"; }
  tmp="$(mktemp -d)"
  trap 'rm -rf "$tmp"' EXIT
  cat > "$tmp/hynor.applescript" <<APPLESCRIPT
set hynorDir to $(as_string "$repo")
set hynorProject to $(as_string "$project")
set launcher to $(as_string "$launcher")
do shell script "HYNOR_DIR=" & quoted form of hynorDir & " HYNOR_PROJECT=" & quoted form of hynorProject & " /bin/bash " & quoted form of launcher
APPLESCRIPT
  osacompile -o "$tmp/Hynor.app" "$tmp/hynor.applescript" 2>/dev/null
  cp "$repo/scripts/atalho/hynor.icns" "$tmp/Hynor.app/Contents/Resources/applet.icns"
  xattr -cr "$tmp/Hynor.app"
  codesign --force --deep --sign - "$tmp/Hynor.app" 2>/dev/null || { echo "Não consegui assinar o Hynor.app." >&2; exit 1; }
  app="$HOME/Desktop/Hynor.app"
  rm -rf "$app"
  ditto "$tmp/Hynor.app" "$app"
  echo "Pronto: Hynor.app está na Área de Trabalho. Arraste para o Dock se quiser."
else
  apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$apps"
  entry="$apps/hynor.desktop"
  cat > "$entry" <<DESKTOP
[Desktop Entry]
Type=Application
Name=Hynor
Comment=Abrir o painel de investimentos
Exec=env "HYNOR_DIR=$repo" "HYNOR_PROJECT=$project" bash "$launcher"
Icon=$repo/scripts/atalho/hynor.png
Terminal=false
Categories=Office;Finance;
DESKTOP
  chmod +x "$entry"
  desktop="$(xdg-user-dir DESKTOP 2>/dev/null || echo "$HOME/Desktop")"
  where="no menu de aplicativos"
  if [ -d "$desktop" ]; then
    where="no menu de aplicativos e na Área de Trabalho"
    cp "$entry" "$desktop/hynor.desktop"
    chmod +x "$desktop/hynor.desktop"
    gio set "$desktop/hynor.desktop" metadata::trusted true >/dev/null 2>&1 || true
  fi
  echo "Pronto: Hynor está $where."
fi
