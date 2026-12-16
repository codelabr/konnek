-- Room summaries written by a self-hosted LLM. A room's summary is a list of segments; each covers the messages
-- (from_message_id, to_message_id] and is shared by every member who turned summaries on.
CREATE TABLE room_summary_segments (
  id bigint NOT NULL AUTO_INCREMENT,
  created_at datetime(6) NOT NULL,
  updated_at datetime(6) NOT NULL,
  version bigint DEFAULT NULL,
  room_id bigint NOT NULL,
  from_message_id bigint NOT NULL,
  to_message_id bigint NOT NULL,
  first_message_at datetime(6) DEFAULT NULL,
  last_message_at datetime(6) DEFAULT NULL,
  message_count int NOT NULL,
  content json DEFAULT NULL,
  language varchar(5) COLLATE utf8mb4_unicode_ci NOT NULL,
  status enum('PENDING','READY','STALE','FAILED') COLLATE utf8mb4_unicode_ci NOT NULL,
  trigger_type enum('SCHEDULED','MANUAL','REGENERATE') COLLATE utf8mb4_unicode_ci NOT NULL,
  model varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  prompt_version varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  input_tokens int DEFAULT NULL,
  output_tokens int DEFAULT NULL,
  duration_ms int DEFAULT NULL,
  attempts int NOT NULL DEFAULT 0,
  PRIMARY KEY (id),
  UNIQUE KEY uk_summary_room_to (room_id, to_message_id),
  KEY idx_summary_status (status, updated_at),
  CONSTRAINT fk_summary_segment_room FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- One row per room that has been summarized: the watermark (highest message covered) and scheduling state.
CREATE TABLE room_summary_state (
  id bigint NOT NULL AUTO_INCREMENT,
  created_at datetime(6) NOT NULL,
  updated_at datetime(6) NOT NULL,
  version bigint DEFAULT NULL,
  room_id bigint NOT NULL,
  last_summarized_message_id bigint NOT NULL DEFAULT 0,
  last_run_at datetime(6) DEFAULT NULL,
  consecutive_failures int NOT NULL DEFAULT 0,
  backoff_until datetime(6) DEFAULT NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_summary_state_room (room_id),
  CONSTRAINT fk_summary_state_room FOREIGN KEY (room_id) REFERENCES rooms (id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Per-user choice: summaries off by default; when on, every room type is included unless unticked.
ALTER TABLE user_settings
    ADD COLUMN summary_enabled tinyint(1) DEFAULT '0',
    ADD COLUMN summary_direct tinyint(1) DEFAULT '1',
    ADD COLUMN summary_group tinyint(1) DEFAULT '1',
    ADD COLUMN summary_channel tinyint(1) DEFAULT '1';

-- Per-room opt-out.
ALTER TABLE rooms
    ADD COLUMN summaries_disabled bit(1) NOT NULL DEFAULT b'0';

-- Admin settings; the feature starts switched off.
ALTER TABLE server_configuration
    ADD COLUMN summary_enabled bit(1) NOT NULL DEFAULT b'0',
    ADD COLUMN summary_interval_minutes int NOT NULL DEFAULT 30,
    ADD COLUMN summary_min_new_messages int NOT NULL DEFAULT 10,
    ADD COLUMN summary_manual_min_new_messages int NOT NULL DEFAULT 3,
    ADD COLUMN summary_max_messages_per_segment int NOT NULL DEFAULT 300,
    ADD COLUMN summary_max_rooms_per_run int NOT NULL DEFAULT 50,
    ADD COLUMN summary_language varchar(5) COLLATE utf8mb4_unicode_ci NOT NULL DEFAULT 'en',
    ADD COLUMN summary_manual_per_hour int NOT NULL DEFAULT 5,
    ADD COLUMN summary_manual_per_day int NOT NULL DEFAULT 20,
    ADD COLUMN summary_room_cooldown_minutes int NOT NULL DEFAULT 5,
    ADD COLUMN summary_max_queued_manual int NOT NULL DEFAULT 20,
    ADD COLUMN summary_retention_days int NOT NULL DEFAULT 30;
