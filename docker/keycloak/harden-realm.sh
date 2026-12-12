#!/usr/bin/env bash
# Hardens the "konnek" realm of a running Keycloak (idempotent; safe to run again).
#   - Password policy and brute-force lockout (lockout also for the master realm, home of the Keycloak admin)
#   - Languages offered on the login pages (English default, Spanish, Vietnamese)
#   - MFA: users with the realm role KONNEK_ADMIN must use an OTP (they set it up at their next login);
#     everyone else keeps the default behaviour (OTP only if they configured one themselves)
#
# The realm import (docker/keycloak/import/konnek-realm.json) only applies to a brand-new realm, so an existing
# realm is updated with this script:
#   docker compose exec -T keycloak bash -s < docker/keycloak/harden-realm.sh
# It signs in to the master realm with KEYCLOAK_ADMIN / KEYCLOAK_ADMIN_PASSWORD, or inside the Keycloak container with
# its KC_BOOTSTRAP_ADMIN_USERNAME / KC_BOOTSTRAP_ADMIN_PASSWORD (never printed).
# The compose service `keycloak-init` runs it automatically after Keycloak is healthy (KC_SERVER set there).
set -euo pipefail

KC=/opt/keycloak/bin/kcadm.sh
KC_SERVER=${KC_SERVER:-http://localhost:8180}
REALM=konnek
FLOW=browser-admin-mfa
ADMIN_ROLE=KONNEK_ADMIN
# Priority for executions this script adds: Keycloak runs a flow's executions by priority, the built-in ones have
# 10, 20, ... and a newly created one gets 0, which would put it first
LAST=1000

ADMIN_USER=${KEYCLOAK_ADMIN:-${KC_BOOTSTRAP_ADMIN_USERNAME:-}}
ADMIN_PASSWORD=${KEYCLOAK_ADMIN_PASSWORD:-${KC_BOOTSTRAP_ADMIN_PASSWORD:-}}

"$KC" config credentials --server "$KC_SERVER" --realm master \
  --user "$ADMIN_USER" --password "$ADMIN_PASSWORD" >/dev/null

echo "== Password policy and brute-force protection"
"$KC" update "realms/$REALM" \
  -s 'passwordPolicy=length(12) and upperCase(1) and lowerCase(1) and digits(1) and notUsername(undefined) and passwordHistory(3)' \
  -s bruteForceProtected=true -s failureFactor=5 -s waitIncrementSeconds=60 -s maxFailureWaitSeconds=900 \
  -s maxDeltaTimeSeconds=43200 -s permanentLockout=false

# Same languages as the chat client (LANGUAGES in chatclient/src/i18n/index.ts), English first and default
echo "== Languages: en (default), es, vi"
"$KC" update "realms/$REALM" \
  -s internationalizationEnabled=true -s 'supportedLocales=["en","es","vi"]' -s defaultLocale=en

# The master realm holds the Keycloak administrator, who controls every realm: same lockout there
echo "== Brute-force protection for the master realm"
"$KC" update realms/master \
  -s bruteForceProtected=true -s failureFactor=5 -s waitIncrementSeconds=60 -s maxFailureWaitSeconds=900 \
  -s maxDeltaTimeSeconds=43200 -s permanentLockout=false

# Execution id of the first execution in flow $1 whose providerId is $2 (empty if none)
execution_id() {
  "$KC" get "authentication/flows/$(printf '%s' "$1" | sed 's/ /%20/g')/executions" -r "$REALM" --format csv \
    --fields id,providerId --noquotes | grep -F ",$2" | head -n 1 | cut -d, -f1
}

# Sets the requirement of an execution this script added and moves it after the built-in ones
set_requirement() { # flow, execution id, requirement
  "$KC" update "authentication/flows/$(printf '%s' "$1" | sed 's/ /%20/g')/executions" -r "$REALM" \
    -b "{\"id\":\"$2\",\"requirement\":\"$3\",\"priority\":$LAST}" >/dev/null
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

  # The built-in second-factor subflow (asks for OTP when the user has configured it) now only applies to
  # non-admins ... It is "Browser - Conditional 2FA" in realms created by Keycloak 26 and "Browser - Conditional OTP"
  # in older ones.
  second_factor=$("$KC" get "authentication/flows/$FLOW/executions" -r "$REALM" --format csv --fields displayName \
    --noquotes | { grep -E "^$FLOW Browser - Conditional (2FA|OTP)$" || true; } | head -n 1)
  [ -n "$second_factor" ] || { echo "No conditional 2FA/OTP subflow in $FLOW" >&2; exit 1; }
  add_role_condition "$second_factor" "konnek-not-admin" true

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

# --- Optional settings for a server deployment (docker/server/compose.yml sets them; unset = left as they are) ---

# REALM_SSL_REQUIRED: none | external | all (the import file uses none, for the plain-HTTP local stack)
if [ -n "${REALM_SSL_REQUIRED:-}" ]; then
  echo "== Require SSL: $REALM_SSL_REQUIRED"
  "$KC" update "realms/$REALM" -s "sslRequired=$REALM_SSL_REQUIRED"
fi

# REALM_REGISTRATION_ALLOWED: true | false (self-registration; new users get KONNEK_USER)
if [ -n "${REALM_REGISTRATION_ALLOWED:-}" ]; then
  echo "== Self-registration allowed: $REALM_REGISTRATION_ALLOWED"
  "$KC" update "realms/$REALM" -s "registrationAllowed=$REALM_REGISTRATION_ALLOWED"
fi

# KONNEK_WEB_URL: the only origin of the BFF client's redirect URIs, web origins and post-logout redirect URIs
# (replaces the localhost entries of the import file; also applies a changed domain to an existing realm)
if [ -n "${KONNEK_WEB_URL:-}" ]; then
  web_url=${KONNEK_WEB_URL%/}
  client_id=$("$KC" get clients -r "$REALM" -q "clientId=${KEYCLOAK_CLIENT_ID:-konnek}" --fields id --format csv --noquotes \
    | head -n 1)
  if [ -n "$client_id" ]; then
    echo "== Client ${KEYCLOAK_CLIENT_ID:-konnek}: redirect URIs and web origins limited to $web_url"
    "$KC" update "clients/$client_id" -r "$REALM" \
      -s "redirectUris=[\"$web_url/*\"]" -s "webOrigins=[\"$web_url\"]" \
      -s "attributes.\"post.logout.redirect.uris\"=$web_url/*"
  fi
fi

# DISABLE_DEMO_USERS=true: disables the seed users alice and bob (admin stays: it is the first administrator)
if [ "${DISABLE_DEMO_USERS:-}" = "true" ]; then
  for demo_user in alice bob; do
    user_id=$("$KC" get users -r "$REALM" -q "username=$demo_user" -q exact=true --fields id --format csv --noquotes \
      | head -n 1)
    if [ -n "$user_id" ]; then
      echo "== Disabling demo user $demo_user"
      "$KC" update "users/$user_id" -r "$REALM" -s enabled=false
    fi
  done
fi

echo "== Done. Summary:"
"$KC" get "realms/$REALM" --fields passwordPolicy,bruteForceProtected,failureFactor,browserFlow
"$KC" get "authentication/flows/$FLOW/executions" -r "$REALM" --format csv --fields level,displayName,requirement --noquotes
