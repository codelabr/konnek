-- Server configuration keeps only settings the application applies at runtime. Allowed origins, WebSocket
-- heartbeat/timeout and connection limits are environment configuration (application.yml / env vars); there is no
-- server region setting, and no setting needs a restart.
ALTER TABLE server_configuration
    DROP COLUMN allowed_origins,
    DROP COLUMN heartbeat_interval_seconds,
    DROP COLUMN timeout_seconds,
    DROP COLUMN max_concurrent_connections,
    DROP COLUMN server_region,
    DROP COLUMN requires_restart,
    DROP COLUMN pending_restart_changes;

-- Message retention (daily job + manual cleanup) starts at "keep forever" (0) until an admin chooses a period.
UPDATE server_configuration SET message_retention_days = 0;
