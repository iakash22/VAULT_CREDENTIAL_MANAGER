#!/usr/bin/env bash
# Build Vault from this checkout and start it on this server. From the repository root:
#   bash deploy/publish.sh
#
# Settings and passwords stay on the server in $DEPLOY_ROOT/.env.production and are never overwritten.
set -euo pipefail

DEPLOY_ROOT="${DEPLOY_ROOT:-/srv/apps/vault}"
ENV_FILE="$DEPLOY_ROOT/.env.production"
BACKUPS="$DEPLOY_ROOT/backups"
KEEP_BACKUPS=14
cd "$(dirname "${BASH_SOURCE[0]}")/.."

fail() {
  echo "ERROR: $*" >&2
  exit 1
}

compose() {
  docker compose -f deploy/docker-compose.yml --env-file "$ENV_FILE" "$@"
}

[[ -d "$DEPLOY_ROOT" ]] || fail "$DEPLOY_ROOT doesn't exist. See deploy/README.md."

if [[ ! -f "$ENV_FILE" ]]; then
  # A new password would not open a database that already exists.
  if docker volume inspect vault_postgres_data >/dev/null 2>&1; then
    fail "$ENV_FILE is missing, but Vault's database exists. Put the old file back: it holds the database password."
  fi
  [[ -n "${VAULT_DOMAIN:-}" ]] || fail "first run: VAULT_DOMAIN=vault.example.com bash deploy/publish.sh"
  bind="${VAULT_BIND:-$(tailscale ip -4 | head -n 1)}"
  [[ -n "$bind" ]] || fail "no Tailscale address found. Set VAULT_BIND."
  (
    umask 077
    cat >"$ENV_FILE" <<EOF
VAULT_DOMAIN=$VAULT_DOMAIN
VAULT_BIND=$bind
POSTGRES_PASSWORD=$(openssl rand -hex 32)
JWT_SECRET=$(openssl rand -hex 48)
# The first person to sign up owns the vault, and nobody else can sign up.
SINGLE_USER_MODE=true
EOF
  )
  echo "==> Created $ENV_FILE with new random passwords"
fi
# Otherwise a value left in this shell would win over the file.
unset VAULT_DOMAIN VAULT_BIND POSTGRES_PASSWORD JWT_SECRET SINGLE_USER_MODE

# Stops here when a setting is empty, before anything changes.
compose config --quiet

echo "==> Building (the running vault stays up)"
compose build --pull

if [[ -n "$(compose ps --status running --quiet postgres)" ]]; then
  echo "==> Backing up the database"
  (
    umask 077
    mkdir -p "$BACKUPS"
    file="$BACKUPS/vault-$(date +%Y%m%d-%H%M%S).dump"
    compose exec -T postgres pg_dump -U vault -Fc vault >"$file.part"
    mv "$file.part" "$file"
    echo "  $file"
    # The names sort by date, so the oldest come last.
    find "$BACKUPS" -name 'vault-*.dump' | sort -r | tail -n +$((KEEP_BACKUPS + 1)) | xargs -r rm --
  )
fi

echo "==> Starting"
if ! compose up -d --remove-orphans --wait --wait-timeout 240; then
  compose logs --tail=60 api web
  fail "Vault didn't start. The log is above."
fi
# The web container isn't replaced when only its nginx settings changed.
compose exec -T web nginx -t -q
compose exec -T web nginx -s reload

echo "==> Checking the app and the database through nginx"
compose exec -T web wget -qO- http://127.0.0.1/api/v1/ready
echo
page="$(compose exec -T web wget -qO- http://127.0.0.1/)"
[[ "$page" == *'<div id="root">'* ]] || fail "the web app isn't being served."

docker image prune -f --filter "label=com.docker.compose.project=vault" >/dev/null
echo "Vault is running."
