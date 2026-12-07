#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"
if [[ "$(uname -m)" != x86_64 ]]; then echo 'SQL Server requires an x86-64 host.' >&2; exit 1; fi
if [[ ! -e .cloud.env ]]; then
  (umask 077; set -o noclobber
   { printf 'BK_SA_PASSWORD=Aa1%s\n' "$(openssl rand -hex 32)"
     printf 'BK_APP_PASSWORD=Aa1%s\n' "$(openssl rand -hex 32)"
     printf 'BK_BOOTSTRAP_PASSWORD=Aa1%s\n' "$(openssl rand -hex 32)"
   } > .cloud.env)
fi
if [[ -n "${CODESPACE_NAME:-}" && -n "${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN:-}" ]]; then
 export APP_ORIGINS="https://${CODESPACE_NAME}-3000.${GITHUB_CODESPACES_PORT_FORWARDING_DOMAIN}"
fi
mkdir -p documents/{chia-se,noi-bo}
# The web container runs as UID 1000. Preserve existing files and their contents.
if [[ "$(stat -c %u documents/chia-se)" != "1000" ]]; then
 sudo chown 1000 documents/chia-se
fi
docker compose --env-file .cloud.env -f compose.cloud.yml up --build -d
for attempt in {1..45}; do
 if curl -fsS http://127.0.0.1:3000/api/health; then printf '\n'; exit 0; fi
 sleep 2
done
docker compose --env-file .cloud.env -f compose.cloud.yml logs --tail=25 web
exit 1
