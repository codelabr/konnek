// Browser-facing Keycloak used for the "My account" and "Manage in Keycloak" links.
// Resolution order: runtime config (/config.js, written by the Docker web image from its KEYCLOAK_URL /
// KEYCLOAK_REALM env vars), then the build-time VITE_KEYCLOAK_URL / VITE_KEYCLOAK_REALM, then the local
// Docker Keycloak.
interface KonnekRuntimeConfig {
  keycloakUrl?: string;
  keycloakRealm?: string;
}

declare global {
  interface Window {
    __KONNEK_CONFIG__?: KonnekRuntimeConfig;
  }
}

const runtimeConfig: KonnekRuntimeConfig = window.__KONNEK_CONFIG__ ?? {};

const KEYCLOAK_URL = (
  runtimeConfig.keycloakUrl ||
  import.meta.env.VITE_KEYCLOAK_URL ||
  'http://keycloak.localhost:8180'
).replace(/\/+$/, '');
const KEYCLOAK_REALM = runtimeConfig.keycloakRealm || import.meta.env.VITE_KEYCLOAK_REALM || 'konnek';

export const keycloakAccountUrl = `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}/account`;
export const keycloakAdminUsersUrl = `${KEYCLOAK_URL}/admin/${KEYCLOAK_REALM}/console/#/${KEYCLOAK_REALM}/users`;
