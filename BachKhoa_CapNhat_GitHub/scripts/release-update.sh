#!/usr/bin/env bash
# Update only the application; retain database/document volumes and host config.
set -Eeuo pipefail
umask 077

fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 3 ]] || fail 'Usage: release-update.sh ROOT staging|production ghcr.io/OWNER/REPO@sha256:DIGEST'
root=$1 environment=$2 target=$3
[[ $environment == staging || $environment == production ]] || fail 'Invalid environment.'
[[ $target =~ ^ghcr\.io/[a-z0-9][a-z0-9._-]*/[a-z0-9][a-z0-9._-]*@sha256:[a-f0-9]{64}$ ]] || fail 'Use an immutable GHCR image digest.'
cd "$root"
[[ -f .env.$environment && -f compose.$environment.yml && -f compose.release.yml ]] || fail 'Initialize this stack and its private environment file first.'
exec 9>.release.lock
flock -n 9 || fail 'Another release is running.'

dc() { docker compose --env-file ".env.$environment" -f "compose.$environment.yml" -f compose.release.yml "$@"; }
export RELEASE_IMAGE=$target
dc config --quiet
app=$(dc ps -q app)
[[ -n $app ]] || fail 'This updater requires an existing application; follow bootstrap instructions first.'
[[ $(docker inspect --format '{{.State.Running}}' "$app") == true ]] || fail 'Existing application must be running.'
previous=$(docker inspect --format '{{.Image}}' "$app")
[[ $previous =~ ^sha256:[a-f0-9]{64}$ ]] || fail 'Cannot determine the previous image ID.'

# Pull/check before interrupting access. Automatic releases may not change SQL.
docker pull "$target"
hash_js="const fs=require('node:fs'),c=require('node:crypto');process.stdout.write(c.createHash('sha256').update(fs.readFileSync('/app/db/schema.sql')).digest('hex'))"
old_schema=$(docker exec "$app" node -e "$hash_js")
new_schema=$(docker run --rm --network none --entrypoint node "$target" -e "$hash_js")
[[ $old_schema =~ ^[a-f0-9]{64}$ && $old_schema == "$new_schema" ]] || fail 'SQL schema changed. Review and test a manual migration before deploying; application was not stopped.'

backup="backups/release-$(date -u +%Y%m%dT%H%M%SZ)-$$"
mkdir -m 700 -p "$backup"
printf 'environment=%s\nprevious_image=%s\ntarget_image=%s\n' "$environment" "$previous" "$target" > "$backup/release.txt"
if [[ -f .release.env ]]; then cp .release.env "$backup/previous-release.env"; fi
changed=false
recover() {
  local result=$?
  trap - EXIT INT TERM
  if [[ $result != 0 && $changed == true ]]; then
    printf '%s\n' 'Release failed; restarting the previous application image without restoring or deleting data.' >&2
    export RELEASE_IMAGE=$previous
    if dc up -d --no-build --no-deps --wait --wait-timeout 120 app; then
      if [[ -f $backup/previous-release.env ]]; then
        cp "$backup/previous-release.env" .release.env
      else
        rm -f .release.env
      fi
      rm -f .release.env.next
    else
      printf 'Previous application did not recover; operator intervention required. Backup: %s\n' "$backup" >&2
    fi
  fi
  exit "$result"
}
trap recover EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

# Stop writers before taking the DB/files pair. Only this app may write here.
changed=true
dc stop -t 30 app
dc exec -T db pg_dump -U atlas -d atlas -Fc > "$backup/database.dump.part"
mv "$backup/database.dump.part" "$backup/database.dump"
docker run --rm --network none --user 0 --volumes-from "$app:ro" --entrypoint tar "$previous" -czf - -C /app/storage . > "$backup/documents.tar.gz.part"
mv "$backup/documents.tar.gz.part" "$backup/documents.tar.gz"
[[ -s $backup/database.dump && -s $backup/documents.tar.gz ]] || fail 'Empty backup; update aborted.'
(cd "$backup" && sha256sum database.dump documents.tar.gz > SHA256SUMS)

dc up -d --no-build --no-deps --wait --wait-timeout 120 app
dc exec -T app node -e '
  (async()=>{
    const base="http://127.0.0.1:3000";
    const h=await fetch(base+"/api/health");if(!h.ok||!(await h.json()).ok)throw Error("Database health failed");
    const c=await fetch(base+"/api/config");if(!c.ok||(await c.json()).demoLogin!==false)throw Error("Public demo login must be disabled");
    if((await fetch(base+"/api/records")).status!==401)throw Error("Archive authentication failed");
  })().catch(()=>{console.error("Release smoke check failed");process.exit(1)});
'
printf 'RELEASE_IMAGE=%s\n' "$target" > .release.env.next
mv .release.env.next .release.env
printf 'success\n' > "$backup/status"
changed=false
printf 'Release healthy. Image: %s\nBackup: %s/%s\n' "$target" "$PWD" "$backup"
