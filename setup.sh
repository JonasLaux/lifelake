#!/bin/sh
set -euC
cd "$(dirname "$0")"
if [ -e .env ] || [ -L .env ]; then
    echo "Keeping existing .env"
    exit 0
fi
umask 077
admin=$(openssl rand -hex 32)
agent=$(openssl rand -hex 32)
master=$(openssl rand -hex 32)
{
    printf 'LIFELAKE_ADMIN_TOKEN=%s\nLIFELAKE_MCP_TOKEN=%s\nLIFELAKE_MASTER_KEY=%s\n' "$admin" "$agent" "$master"
    sed -n '/^LIFELAKE_ORIGIN=/,$p' .env.example
} > .env
echo "Created .env. Keep it private. Run docker compose up -d --build."
