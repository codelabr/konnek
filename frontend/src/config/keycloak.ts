// Browser-facing Keycloak used for the "My account" and "Manage in Keycloak" links.
// Defaults target the local Docker Keycloak; set VITE_KEYCLOAK_URL / VITE_KEYCLOAK_REALM for a deployment.
const KEYCLOAK_URL = (import.meta.env.VITE_KEYCLOAK_URL || 'http://keycloak.localhost:8180').replace(/\/+$/, '');
const KEYCLOAK_REALM = import.meta.env.VITE_KEYCLOAK_REALM || 'konnek';

export const keycloakAccountUrl = `${KEYCLOAK_URL}/realms/${KEYCLOAK_REALM}/account`;
export const keycloakAdminUsersUrl = `${KEYCLOAK_URL}/admin/${KEYCLOAK_REALM}/console/#/${KEYCLOAK_REALM}/users`;
