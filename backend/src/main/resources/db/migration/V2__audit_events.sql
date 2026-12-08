-- Append-only audit trail of administrative and security-relevant actions (who did what, to what, from where).
-- The application only ever INSERTs into this table.
CREATE TABLE audit_events (
  id bigint NOT NULL AUTO_INCREMENT,
  occurred_at datetime(6) NOT NULL,
  actor_user_id bigint DEFAULT NULL,
  actor_username varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  action varchar(64) COLLATE utf8mb4_unicode_ci NOT NULL,
  target_type varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  target_id varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  details json DEFAULT NULL,
  ip_address varchar(64) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (id),
  KEY idx_audit_occurred (occurred_at),
  KEY idx_audit_actor (actor_user_id, occurred_at),
  KEY idx_audit_action (action, occurred_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
