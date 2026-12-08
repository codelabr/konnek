import {
  Shield24Regular,
  ShieldKeyhole24Regular,
  LockClosed24Regular,
  History24Regular,
  Globe24Regular,
} from '@fluentui/react-icons';

interface Fact {
  title: string;
  text: React.ReactNode;
}

function Section({
  icon,
  gradient,
  title,
  subtitle,
  facts,
}: {
  icon: React.ReactNode;
  gradient: string;
  title: string;
  subtitle: string;
  facts: Fact[];
}) {
  return (
    <div className="bg-surface-base border border-stroke-default rounded-lg">
      <div className="px-6 py-4 border-b border-stroke-default flex items-center gap-3">
        <div className={`w-10 h-10 rounded-lg bg-gradient-to-br ${gradient} flex items-center justify-center`}>
          {icon}
        </div>
        <div>
          <h3 className="text-sm font-semibold text-text-primary">{title}</h3>
          <p className="text-xs text-text-tertiary">{subtitle}</p>
        </div>
      </div>
      <div className="p-6 space-y-3">
        {facts.map((fact) => (
          <div key={fact.title} className="p-4 bg-surface-secondary rounded-lg">
            <div className="font-medium text-sm text-text-primary mb-1">{fact.title}</div>
            <div className="text-sm text-text-secondary">{fact.text}</div>
          </div>
        ))}
      </div>
    </div>
  );
}

const code = (text: string) => <code className="text-xs">{text}</code>;

export default function SecurityAccess() {
  return (
    <div className="p-6 space-y-6 max-w-4xl">
      <div>
        <h2 className="text-lg font-semibold text-text-primary">Security & Access</h2>
        <p className="text-sm text-text-secondary mt-1">
          How sign-in, permissions and data protection work in Konnek. This page describes the built-in behaviour;
          there is nothing to configure here.
        </p>
      </div>

      <Section
        icon={<ShieldKeyhole24Regular className="text-white" />}
        gradient="from-blue-500 to-blue-600"
        title="Sign-in"
        subtitle="Keycloak, OpenID Connect"
        facts={[
          {
            title: 'Keycloak single sign-on',
            text: (
              <>
                Both web apps sign in through Keycloak with the OpenID Connect authorization-code flow. The backend
                accepts only tokens issued by the Konnek realm for the Konnek client.
              </>
            ),
          },
          {
            title: 'Session cookie instead of tokens in the browser',
            text: (
              <>
                The backend exchanges the login code itself and keeps the tokens in an encrypted (AES-GCM),
                HttpOnly session cookie ({code('KONNEK_SESSION')}). Page scripts cannot read it, and the portal
                never handles access or refresh tokens directly.
              </>
            ),
          },
          {
            title: 'Mandatory one-time password for administrators',
            text: (
              <>
                Users with the {code('KONNEK_ADMIN')} role must enter a one-time password (OTP) when they sign in
                and are asked to set one up if they have none. Other users get an OTP prompt only if they set one
                up themselves.
              </>
            ),
          },
          {
            title: 'Password policy and brute-force lockout',
            text: (
              <>
                Passwords need at least 12 characters with upper- and lower-case letters and a digit, must not
                equal the username and must differ from the last 3 passwords. After 5 failed sign-ins an account
                is locked temporarily, starting at 1 minute and growing to at most 15 minutes.
              </>
            ),
          },
        ]}
      />

      <Section
        icon={<Shield24Regular className="text-white" />}
        gradient="from-purple-500 to-purple-600"
        title="Roles"
        subtitle="Assigned in Keycloak as realm roles"
        facts={[
          {
            title: 'ADMIN (KONNEK_ADMIN)',
            text: (
              <>
                Full admin portal, including Settings: server configuration, integrations and SIP, the audit log,
                and maintenance (cleanup, caches, search index, re-encryption). Settings is available to this
                role only.
              </>
            ),
          },
          {
            title: 'MODERATOR (KONNEK_MODERATOR)',
            text: <>Admin portal without Settings: dashboard, analytics, users, rooms and the media library.</>,
          },
          {
            title: 'USER (KONNEK_USER)',
            text: <>The web chat only; no access to the admin portal.</>,
          },
        ]}
      />

      <Section
        icon={<Globe24Regular className="text-white" />}
        gradient="from-teal-500 to-teal-600"
        title="Request protection"
        subtitle="Checks on every API call"
        facts={[
          {
            title: 'Origin check',
            text: (
              <>
                Requests that change data (POST, PUT, PATCH, DELETE) are rejected unless their Origin or Referer
                is one of Konnek&apos;s own web apps, which blocks cross-site request forgery.
              </>
            ),
          },
          {
            title: 'Rate limiting',
            text: (
              <>
                Sign-in, token refresh, uploads, searches and friend requests are rate limited per user (or per
                IP address before sign-in). Sign-in and upload limits stay closed if the limiter is unavailable.
              </>
            ),
          },
          {
            title: 'Room membership checks',
            text: <>Every read or write of a room, message, poll or location checks that the caller is a member.</>,
          },
        ]}
      />

      <Section
        icon={<LockClosed24Regular className="text-white" />}
        gradient="from-indigo-500 to-indigo-600"
        title="Data protection"
        subtitle="Encryption of sensitive values"
        facts={[
          {
            title: 'Encrypted columns with key rotation',
            text: (
              <>
                SIP passwords are stored encrypted with AES-GCM. Each value records the id of the key that
                encrypted it, so {code('DATA_ENCRYPTION_KEY')} can be rotated: old values stay readable with the
                previous key, and Maintenance → Re-encrypt Sensitive Data rewrites them with the active key.
              </>
            ),
          },
        ]}
      />

      <Section
        icon={<History24Regular className="text-white" />}
        gradient="from-orange-500 to-orange-600"
        title="Audit log"
        subtitle="Settings → Audit Log"
        facts={[
          {
            title: 'Administrative actions are recorded',
            text: (
              <>
                Changes to users, rooms, media, settings, SIP and maintenance runs are written to an append-only
                audit log with the acting user, time, target and client IP address. Passwords and secrets are never
                written to it.
              </>
            ),
          },
        ]}
      />
    </div>
  );
}
