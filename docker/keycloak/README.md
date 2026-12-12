# Konnek Keycloak Theme

Custom Keycloak 26 login theme for Konnek, in the Konnek blue palette. On a wide screen the page has two halves: a brand panel (logo, name, tagline over a drawing of the logo's node network) and the form in a card that overlaps the seam; below 768px the panel becomes a band and the card rises into it. Pages have an EN/ES/VI language toggle (always in that order), a show/hide password button and a busy state on the submit button. No PatternFly: the theme loads only its own `styles.css` and `login.js`.

## Theme Contents

| Screen | Template | Description |
|--------|----------|-------------|
| Login | `login.ftl` | Username/password with remember me; when Keycloak asks to sign in again (e.g. before a password change) only the password, under the known account |
| Registration | `register.ftl` | Full sign-up form with validation |
| Forgot Password | `login-reset-password.ftl` | Email/username reset link |
| OTP / 2FA | `login-otp.ftl` | Authenticator code input |
| Update Profile | `login-update-profile.ftl` | Edit name and email |
| Change Password | `login-update-password.ftl` | New password twice, sign out other devices, Cancel back to the app (the web chat's "Change password" menu item) |
| Error | `error.ftl` | Styled error page |

## Account console ("My account")

`themes/konnek/account/` extends Keycloak's React account console (`parent=keycloak.v3`) with `css/account.css` (PatternFly 5 variable overrides: Konnek blue header and primary colour, light sidebar, system font, 6px controls; `darkMode=false` keeps the console light), the `img/konnek-wordmark.svg` header logo and the Konnek favicon. The realm sets `accountTheme: konnek` next to `loginTheme`. Bump the `?v=` in its `styles` property when `account.css` changes.

## File Structure

```
themes/konnek/
└── login/
    ├── theme.properties              # Theme config (parent=base)
    ├── template.ftl                  # Base layout (brand panel, card, language toggle)
    ├── login.ftl                     # Login screen
    ├── register.ftl                  # Registration screen
    ├── login-reset-password.ftl      # Forgot password
    ├── login-otp.ftl                 # OTP / 2FA
    ├── login-update-profile.ftl      # Update profile
    ├── error.ftl                     # Error page
    ├── messages/
    │   ├── messages_en.properties    # English translations
    │   ├── messages_es.properties    # Spanish translations
    │   └── messages_vi.properties    # Vietnamese translations
    └── resources/
        ├── css/
        │   └── styles.css            # Full stylesheet (colours as CSS variables in :root)
        ├── js/
        │   └── login.js              # Show/hide password, busy submit button
        └── img/
            └── logo.png              # Konnek app icon
```

## Deployment

### Option 1: Standalone Keycloak

1. **Copy the theme** to your Keycloak installation:

   ```bash
   cp -r themes/konnek /path/to/keycloak/themes/
   ```

   For example, if Keycloak is installed at `/opt/keycloak`:
   ```bash
   cp -r themes/konnek /opt/keycloak/themes/
   ```

2. **Restart Keycloak** to detect the new theme:

   ```bash
   /opt/keycloak/bin/kc.sh start
   ```

3. **Configure the realm** to use the theme:
   - Log in to Keycloak Admin Console (`http://localhost:8080/admin`)
   - Select your realm (e.g., `konnek`)
   - Go to **Realm Settings** → **Themes** tab
   - Set **Login theme** to `konnek`
   - Click **Save**

4. **Set the languages** (`harden-realm.sh` does this for the Konnek realm):
   - Go to **Realm Settings** → **Localization** tab
   - Enable **Internationalization**
   - Set **Supported Locales** to `en`, `es`, `vi`
   - Set **Default Locale** to `en`
   - Click **Save**

5. **Verify** by opening the login page:
   ```
   http://localhost:8080/realms/konnek/account
   ```

### Option 2: Docker

1. **Mount the theme** as a volume in your `docker-compose.yml`:

   ```yaml
   services:
     keycloak:
       image: quay.io/keycloak/keycloak:26.8.2
       command: start-dev
       volumes:
         - ./themes/konnek:/opt/keycloak/themes/konnek
       environment:
         - KC_BOOTSTRAP_ADMIN_USERNAME=admin
         - KC_BOOTSTRAP_ADMIN_PASSWORD=admin
       ports:
         - "8080:8080"
   ```

2. **Start the container**:

   ```bash
   docker-compose up -d
   ```

3. **Configure the realm** (same as Step 3 above).

### Option 3: Docker with Custom Image

If you prefer to bake the theme into your Docker image:

```dockerfile
FROM quay.io/keycloak/keycloak:26.8.2
COPY themes/konnek /opt/keycloak/themes/konnek
```

Build and run:
```bash
docker build -t konnek-keycloak .
docker run -p 8080:8080 -e KC_BOOTSTRAP_ADMIN_USERNAME=admin -e KC_BOOTSTRAP_ADMIN_PASSWORD=admin konnek-keycloak start-dev
```

## Development

### Asset version

Keycloak's resource URL does not change when the theme's files do, so browsers keep the old CSS/JS. `template.ftl` appends `?v=${properties.assetVersion}`: bump `assetVersion` in `theme.properties` whenever `styles.css`, `login.js` or `img/logo.png` changes.

Keycloak also keeps gzip copies of theme files in `/opt/keycloak/data/tmp/kc-gzip-cache`, keyed by its own version only. Both compose files mount `/opt/keycloak/data/tmp` as tmpfs, so `docker compose restart keycloak` starts with an empty cache and serves the edited files.

### Disable Theme Caching

During development, disable Keycloak's theme cache so changes are reflected immediately:

**Standalone:**
Add to `conf/keycloak.conf`:
```properties
spi-theme-static-max-age=-1
spi-theme-cache-themes=false
spi-theme-cache-templates=false
```

**Docker:**
Add environment variables:
```yaml
environment:
  - KC_SPI_THEME_STATIC_MAX_AGE=-1
  - KC_SPI_THEME_CACHE_THEMES=false
  - KC_SPI_THEME_CACHE_TEMPLATES=false
```

### Customization

- **Colors**: Edit `resources/css/styles.css` — primary color is `#1f52d6` (Konnek blue)
- **Logo**: Replace `resources/img/logo.png` with your own (recommended: 512x512px PNG)
- **Translations**: Edit `messages/messages_{en,es,vi}.properties`
- **Templates**: Override any Keycloak login FreeMarker template by adding it to `templates/`

## Languages

- English (en) — default
- Spanish (es)
- Vietnamese (vi)

The same languages as the chat client. The toggle lists them in the order of `locales` in `theme.properties` (Keycloak itself sorts them by their translated names, which changes with the current language).

To add more languages:
1. Add the locale code to `locales` in `theme.properties` (e.g., `locales=en,es,vi,ja`)
2. Create `messages/messages_ja.properties` with translated strings
3. Add it to `supportedLocales` in `import/konnek-realm.json` and `harden-realm.sh`
