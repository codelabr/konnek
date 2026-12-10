#!/usr/bin/env bash
# Builds the server bundle: everything docker/server/compose.yml needs besides the published images, so a server
# can run a release without a copy of this repository.
#
#   docker/server/make-bundle.sh VERSION [OUT_DIR]     e.g. docker/server/make-bundle.sh 0.1.0 dist
#
# Writes OUT_DIR/konnek-server-VERSION.tar.gz (default OUT_DIR: dist) and its .sha256. The archive holds one
# folder, konnek-server-VERSION/, with the same layout as docker/ in this repository:
#   server/     compose.yml, Caddyfile, .env.example (KONNEK_VERSION set to VERSION), README.md
#   keycloak/   login and account theme, realm import, harden-realm.sh
#   mysql/      init script (Keycloak database and user)
#   rabbitmq/   enabled plugins
# Only files tracked by git are packed, as they are in the working tree, so a local .env never ends up in it.
# CI (.github/workflows/ci.yml, job server-bundle) runs this and attaches the result to each v* release.
set -euo pipefail

version=${1:?usage: make-bundle.sh VERSION [OUT_DIR]}
out=${2:-dist}
case "$version" in
  *[!A-Za-z0-9._-]*) echo "Invalid version: $version" >&2; exit 1 ;;
esac

name="konnek-server-$version"
root=$(git rev-parse --show-toplevel)
mkdir -p "$out"
out=$(cd "$out" && pwd)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

git -C "$root" ls-files -z -- docker/server docker/keycloak docker/mysql docker/rabbitmq \
  | tar -C "$root" --null -T - -cf - \
  | tar -C "$tmp" -xf -
mv "$tmp/docker" "$tmp/$name"
rm -f "$tmp/$name/server/make-bundle.sh"

# Pin the images of this release
sed -i "s/^KONNEK_VERSION=.*/KONNEK_VERSION=$version/" "$tmp/$name/server/.env.example"
grep -q "^KONNEK_VERSION=$version\$" "$tmp/$name/server/.env.example"

tar -C "$tmp" --owner=0 --group=0 --sort=name -czf "$out/$name.tar.gz" "$name"
(cd "$out" && sha256sum "$name.tar.gz" > "$name.tar.gz.sha256")
echo "$out/$name.tar.gz"
