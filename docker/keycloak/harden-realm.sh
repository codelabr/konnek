#!/usr/bin/env bash
# Hardens the "konnek" realm of a running Keycloak (idempotent; safe to run again).
#   - Password policy and brute-force lockout
#   - MFA: users with the realm role KONNEK_ADMIN must use an OTP (they set it up at their next login);
#     everyone else keeps the default behaviour (OTP only if they configured one themselves)
#
# The realm import (docker/keycloak/import/konnek-realm.json) only applies to a brand-new realm, so an existing
# realm is updated with this script:
#   docker compose exec -T keycloak bash -s < docker/keycloak/harden-realm.sh
# It signs in to the master realm with the container's KEYCLOAK_ADMIN / KEYCLOAK_ADMIN_PASSWORD (never printed).
# The compose service `keycloak-init` runs it automatically after Keycloak is healthy (KC_SERVER set there).
set -euo pipefail

KC=/opt/keycloak/bin/kcadm.sh
KC_SERVER=${KC_SERVER:-http://localhost:8180}
REALM=konnek
FLOW=browser-admin-mfa
ADMIN_ROLE=KONNEK_ADMIN

"$KC" config credentials --server "$KC_SERVER" --realm master \
  --user "$KEYCLOAK_ADMIN" --password "$KEYCLOAK_ADMIN_PASSWORD" >/dev/null

echo "== Password policy and brute-force protection"
"$KC" update "realms/$REALM" \
  -s 'passwordPolicy=length(12) and upperCase(1) and lowerCase(1) and digits(1) and notUsername(undefined) and passwordHistory(3)' \
  -s bruteForceProtected=true -s failureFactor=5 -s waitIncrementSeconds=60 -s maxFailureWaitSeconds=900 \
  -s maxDeltaTimeSeconds=43200 -s permanentLockout=false

# Execution id of the first execution in flow $1 whose providerId is $2 (empty if none)
execution_id() {
  "$KC" get "authentication/flows/$(printf '%s' "$1" | sed 's/ /%20/g')/executions" -r "$REALM" --format csv \
    --fields id,providerId --noquotes | grep -F ",$2" | head -n 1 | cut -d, -f1
}

set_requirement() { # flow, execution id, requirement
  "$KC" update "authentication/flows/$(printf '%s' "$1" | sed 's/ /%20/g')/executions" -r "$REALM" \
    -b "{\"id\":\"$2\",\"requirement\":\"$3\"}" >/dev/null
}

add_role_condition() { # flow, config alias, negate
  local flow_path id
  flow_path=$(printf '%s' "$1" | sed 's/ /%20/g')
  "$KC" create "authentication/flows/$flow_path/executions/execution" -r "$REALM" -s provider=conditional-user-role >/dev/null
  id=$(execution_id "$1" conditional-user-role)
  set_requirement "$1" "$id" REQUIRED
  "$KC" create "authentication/executions/$id/config" -r "$REALM" \
    -s "alias=$2" -s "config.condUserRole=$ADMIN_ROLE" -s "config.negate=$3" >/dev/null
}

# The image has no awk; ids are taken with grep/cut from CSV output. (Execution display names never contain commas.)
# Empty if the flow does not exist, as in a new realm: grep finds nothing there, which must not end the script
# (set -e with pipefail)
flow_id() {
  "$KC" get authentication/flows -r "$REALM" --fields id,alias --format csv --noquotes \
    | { grep -E ",$1\$" || true; } | head -n 1 | cut -d, -f1
}
bound_flow=$("$KC" get "realms/$REALM" --fields browserFlow --format csv --noquotes)
existing=$(flow_id "$FLOW")
if [ -n "$existing" ] && [ "$bound_flow" != "$FLOW" ]; then
  echo "== Removing an incomplete, unbound $FLOW from an earlier run"
  "$KC" delete "authentication/flows/$existing" -r "$REALM"
  existing=""
fi

if [ -n "$existing" ]; then
  echo "== Flow $FLOW already exists and is bound, keeping it"
else
  echo "== Creating flow $FLOW (copy of the built-in browser flow)"
  "$KC" create authentication/flows/browser/copy -r "$REALM" -s "newName=$FLOW" >/dev/null

  # Existing conditional OTP (user has OTP configured) now only applies to non-admins ...
  add_role_condition "$FLOW Browser - Conditional OTP" "konnek-not-admin" true

  # ... and admins always get the OTP form; Keycloak asks them to configure OTP if they have none yet
  "$KC" create "authentication/flows/$(printf '%s forms' "$FLOW" | sed 's/ /%20/g')/executions/flow" -r "$REALM" \
    -s "alias=$FLOW admin otp" -s type=basic-flow -s provider=registration-page-form \
    -s "description=OTP is mandatory for KONNEK_ADMIN" >/dev/null
  admin_subflow=$("$KC" get "authentication/flows/$(printf '%s forms' "$FLOW" | sed 's/ /%20/g')/executions" -r "$REALM" \
    --format csv --fields id,displayName --noquotes | grep -F ",$FLOW admin otp" | head -n 1 | cut -d, -f1)
  set_requirement "$FLOW forms" "$admin_subflow" CONDITIONAL
  add_role_condition "$FLOW admin otp" "konnek-is-admin" false
  "$KC" create "authentication/flows/$(printf '%s admin otp' "$FLOW" | sed 's/ /%20/g')/executions/execution" -r "$REALM" \
    -s provider=auth-otp-form >/dev/null
  set_requirement "$FLOW admin otp" "$(execution_id "$FLOW admin otp" auth-otp-form)" REQUIRED
fi

echo "== Binding $FLOW as the browser flow"
"$KC" update "realms/$REALM" -s "browserFlow=$FLOW"

echo "== Done. Summary:"
"$KC" get "realms/$REALM" --fields passwordPolicy,bruteForceProtected,failureFactor,browserFlow
"$KC" get "authentication/flows/$FLOW/executions" -r "$REALM" --format csv --fields level,displayName,requirement --noquotes
