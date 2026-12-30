#!/bin/zsh
# Run Job Hunter in the background whenever you're logged in: starts at login, restarts if it crashes.
# It polls while the Mac is awake and catches up after sleep. It only ever listens on this Mac (127.0.0.1).
#
# Usage, from the repo folder:
#   ./scripts/autostart-mac.sh install     start now and at every login
#   ./scripts/autostart-mac.sh uninstall   stop, and don't start at login
#   ./scripts/autostart-mac.sh status      is it running? where are the logs?
#   ./scripts/autostart-mac.sh print      show the launchd file without installing it
set -euo pipefail

LABEL="com.jobhunter.app"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/jobhunter.log"
DOMAIN="gui/$(id -u)"

plist() {
  local npm node_dir
  npm="$(command -v npm)" || { echo "npm not found: run ./scripts/setup-mac.sh first" >&2; exit 1; }
  node_dir="$(dirname "$(command -v node)")"
  # launchd starts programs with a bare PATH, so give it the folders of node, npm and Homebrew explicitly.
  cat <<PLIST
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>WorkingDirectory</key><string>$REPO</string>
  <key>ProgramArguments</key>
  <array><string>$npm</string><string>start</string></array>
  <key>EnvironmentVariables</key>
  <dict><key>PATH</key><string>$node_dir:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin</string></dict>
  <key>RunAtLoad</key><true/>
  <!-- Restart after a crash, but not after a clean stop; wait 30 s between restarts. -->
  <key>KeepAlive</key><dict><key>SuccessfulExit</key><false/></dict>
  <key>ThrottleInterval</key><integer>30</integer>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
PLIST
}

case "${1:-}" in
  install)
    mkdir -p "$(dirname "$PLIST")" "$(dirname "$LOG")"
    plist > "$PLIST"
    plutil -lint "$PLIST" >/dev/null
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    launchctl bootstrap "$DOMAIN" "$PLIST"
    echo "Installed. Job Hunter starts now and at every login: http://127.0.0.1:4870 (give it ~20 s)."
    echo "Logs: $LOG"
    ;;
  uninstall)
    launchctl bootout "$DOMAIN/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"
    echo "Uninstalled: stopped, and won't start at login."
    ;;
  status)
    if launchctl print "$DOMAIN/$LABEL" >/dev/null 2>&1; then
      launchctl print "$DOMAIN/$LABEL" | grep -E "^\s*(state|pid|last exit code)" || true
    else
      echo "Not installed."
    fi
    if curl -fsS -H "Host: 127.0.0.1:4870" http://127.0.0.1:4870/api/health >/dev/null 2>&1; then
      echo "App: answering on http://127.0.0.1:4870"
    else
      echo "App: not answering on http://127.0.0.1:4870"
    fi
    echo "Logs: $LOG"
    ;;
  print)
    plist
    ;;
  *)
    echo "Usage: $0 install | uninstall | status | print" >&2
    exit 2
    ;;
esac
