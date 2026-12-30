#!/bin/zsh
# One-time setup on a Mac: Postgres, Node, databases, dependencies, .env and the company list.
# Safe to re-run: every step checks before it acts. Usage, from the repo folder: ./scripts/setup-mac.sh
set -euo pipefail

cd "$(dirname "$0")/.."
step() { print -P "\n%F{blue}==>%f $1"; }

step "Checking Homebrew"
if ! command -v brew >/dev/null; then
  echo "Homebrew is required. Install it from https://brew.sh (one command, asks for your password), then re-run this script."
  exit 1
fi
BREW_PREFIX="$(brew --prefix)"

step "PostgreSQL 17 (runs in the background, bound to this Mac only)"
brew list postgresql@17 >/dev/null 2>&1 || brew install postgresql@17
brew services start postgresql@17 >/dev/null
PG_BIN="$BREW_PREFIX/opt/postgresql@17/bin"
for _ in {1..30}; do "$PG_BIN/pg_isready" -q -h 127.0.0.1 && break; sleep 1; done
"$PG_BIN/pg_isready" -q -h 127.0.0.1 || { echo "Postgres didn't start. Check: brew services list"; exit 1; }
for db in jobhunter jobhunter_test; do
  if "$PG_BIN/psql" -h 127.0.0.1 -d postgres -Atc "SELECT 1 FROM pg_database WHERE datname = '$db'" | grep -q 1; then
    echo "database $db: exists"
  else
    "$PG_BIN/createdb" -h 127.0.0.1 "$db" && echo "database $db: created"
  fi
done

step "Node.js 22.12 or newer"
if ! command -v node >/dev/null || ! node -e 'const [a,b]=process.versions.node.split(".").map(Number); process.exit(a>22||(a===22&&b>=12)?0:1)'; then
  brew install node
fi
echo "node $(node -v)"

step "Dependencies"
npm ci

step "Settings (.env)"
if [[ -f .env ]]; then
  echo ".env exists: left as is"
else
  cp .env.example .env
  echo "Created .env. Add your Adzuna key there (optional): see the comments in the file."
fi

step "Loading the company list (each job board is checked against its live API; takes a few minutes)"
npm run seed

step "Done"
echo "Start it now:            npm start   (then open http://127.0.0.1:4870)"
echo "Or start it at login:    ./scripts/autostart-mac.sh install"
