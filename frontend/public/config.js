// Runtime configuration of the admin portal, loaded before the app (see src/config/keycloak.ts).
// Empty here, so the build-time VITE_* values apply. The Docker web image serves its own /config.js,
// generated from the container's environment.
window.__KONNEK_CONFIG__ = {};
