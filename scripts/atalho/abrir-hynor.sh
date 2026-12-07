#!/usr/bin/env bash
# Opens the Hynor dashboard: starts Docker if needed, brings the install up and
# opens the browser once the dashboard answers. Used by the desktop shortcut that
# `scripts/criar-atalho.sh` creates (macOS and Linux).
#
#   HYNOR_DIR      install folder (defaults to this repository)
#   HYNOR_PROJECT  Compose project name, when the install used `-p`
set -u

# Started from an icon there is no terminal: keep a log to see what went wrong.
if [ ! -t 2 ]; then
  if [ "$(uname)" = "Darwin" ]; then log="$HOME/Library/Logs/Hynor.log"; else log="${XDG_CACHE_HOME:-$HOME/.cache}/hynor.log"; fi
  mkdir -p "$(dirname "$log")" && exec >>"$log" 2>&1
  echo "--- $(date '+%F %T')"
fi

HYNOR_DIR="${HYNOR_DIR:-$(cd "$(dirname "$0")/../.." && pwd)}"
# Apps opened from the Finder or a launcher get a minimal PATH.
export PATH="$PATH:/usr/local/bin:/opt/homebrew/bin:$HOME/.docker/bin:/Applications/Docker.app/Contents/Resources/bin"

fail() {
  if [ "$(uname)" = "Darwin" ]; then
    osascript -e "display dialog \"$1\" with title \"Hynor\" buttons {\"OK\"} default button 1 with icon caution" >/dev/null 2>&1
  elif command -v notify-send >/dev/null 2>&1; then
    notify-send "Hynor" "$1"
  fi
  echo "Hynor: $1" >&2
  exit 1
}

cd "$HYNOR_DIR" 2>/dev/null || fail "Não achei a instalação em $HYNOR_DIR. Rode scripts/criar-atalho.sh de novo."
command -v docker >/dev/null 2>&1 || fail "O Docker não está instalado."

# The address the browser must use is APP_URL, exactly (see the self-hosting guide).
url="$(sed -n 's/^APP_URL=//p' .env 2>/dev/null | tail -n 1 | tr -d '"'"'"'\r')"
url="${url:-http://localhost:3000}"

if ! docker info >/dev/null 2>&1; then
  if [ "$(uname)" = "Darwin" ]; then
    open -ga Docker || fail "Não consegui abrir o Docker Desktop."
  else
    systemctl --user start docker-desktop >/dev/null 2>&1 || true
  fi
  for _ in $(seq 1 90); do
    docker info >/dev/null 2>&1 && break
    sleep 2
  done
  docker info >/dev/null 2>&1 || fail "O Docker não respondeu. Abra o Docker e tente de novo."
fi

compose=(docker compose)
[ -n "${HYNOR_PROJECT:-}" ] && compose+=(-p "$HYNOR_PROJECT")
"${compose[@]}" up -d >/dev/null 2>&1 || fail "O Docker não conseguiu subir o Hynor. Rode 'docker compose up -d' na pasta $HYNOR_DIR para ver o erro."

for _ in $(seq 1 60); do
  code="$(curl -s -o /dev/null -w '%{http_code}' "$url" 2>/dev/null)"
  [ "$code" != "000" ] && break
  sleep 1
done

if [ "$(uname)" = "Darwin" ]; then open "$url"; else xdg-open "$url" >/dev/null 2>&1 & fi
