-- Konnek baseline schema (Flyway V1).
-- * Empty database: Flyway runs this file.
-- * Existing database without flyway_schema_history: `spring.flyway.baseline-on-migrate` marks it as
--   version 1 without running this file.
-- Every schema change is a new V{n}__description.sql next to this file.

-- Tables are in alphabetical order, so foreign keys are checked only after all of them exist.
SET FOREIGN_KEY_CHECKS = 0;

/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `call_participants` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `audio_enabled` tinyint(1) DEFAULT '0',
  `joined_at` datetime(6) DEFAULT NULL,
  `left_at` datetime(6) DEFAULT NULL,
  `role` enum('INITIATOR','PARTICIPANT') COLLATE utf8mb4_unicode_ci NOT NULL,
  `screen_sharing` tinyint(1) DEFAULT '0',
  `status` enum('CONNECTED','DECLINED','INVITED','JOINING','KICKED','LEFT','MISSED','RECONNECTING','RINGING') COLLATE utf8mb4_unicode_ci NOT NULL,
  `video_enabled` tinyint(1) DEFAULT '0',
  `call_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_call_participant_call` (`call_id`),
  KEY `idx_call_participant_user` (`user_id`),
  CONSTRAINT `FK50r7stdert234bmis4iylmhua` FOREIGN KEY (`call_id`) REFERENCES `calls` (`id`),
  CONSTRAINT `FK5eu3ag4sujw5asf0wkdahcphv` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `calls` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `deleted_by_callee_at` datetime(6) DEFAULT NULL,
  `deleted_by_caller_at` datetime(6) DEFAULT NULL,
  `duration_seconds` bigint DEFAULT NULL,
  `end_reason` enum('CALLEE_BUSY','CALLEE_DECLINED','CALLEE_ENDED','CALLER_BUSY','CALLER_CANCELLED','CALLER_ENDED','CONNECTION_FAILED','RECONNECT_FAILED','TIMEOUT') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ended_at` datetime(6) DEFAULT NULL,
  `livekit_room_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `screen_share_used` tinyint(1) DEFAULT '0',
  `started_at` datetime(6) DEFAULT NULL,
  `status` enum('ACTIVE','BUSY','CANCELLED','CONNECTING','DECLINED','ENDED','FAILED','INITIATING','MISSED','RINGING') COLLATE utf8mb4_unicode_ci NOT NULL,
  `system_message_id` bigint DEFAULT NULL,
  `type` enum('AUDIO','VIDEO') COLLATE utf8mb4_unicode_ci NOT NULL,
  `video_enabled` tinyint(1) DEFAULT '0',
  `callee_id` bigint NOT NULL,
  `caller_id` bigint NOT NULL,
  `room_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKio3ckn3xobs2o8t9fm949si1t` (`livekit_room_name`),
  KEY `idx_call_room` (`room_id`),
  KEY `idx_call_caller` (`caller_id`),
  KEY `idx_call_callee` (`callee_id`),
  KEY `idx_call_status` (`status`),
  KEY `idx_call_started_at` (`started_at`),
  CONSTRAINT `FK8k1mm7qx2kf8p31g7gn5kxrlt` FOREIGN KEY (`callee_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKd982s1pgb8m50bf9wvu08hpfk` FOREIGN KEY (`caller_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKtgfhfxnxg2y8ewx4tqbeprcyc` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `external_contacts` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `avatar_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `notes` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `phone_number` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_external_contact_user_phone` (`user_id`,`phone_number`),
  KEY `idx_external_contact_user` (`user_id`),
  KEY `idx_external_contact_phone` (`phone_number`),
  CONSTRAINT `FK6hhid9adjbqf0uodonsqw76vm` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `friends` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `nickname` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `request_message` varchar(250) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `requested_by` bigint NOT NULL,
  `status` enum('ACCEPTED','BLOCKED','PENDING','REJECTED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `friend_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKlth6n4yyc0s7s16kaqb7lbxh0` (`user_id`,`friend_id`),
  KEY `idx_friend_user_id` (`user_id`),
  KEY `idx_friend_friend_id` (`friend_id`),
  KEY `idx_friend_status` (`status`),
  CONSTRAINT `FKc42eihjtiryeriy8axlkpejo7` FOREIGN KEY (`friend_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKlh21lfp7th1y1tn9g63ihkda9` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `group_call_participants` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `joined_at` datetime(6) DEFAULT NULL,
  `left_at` datetime(6) DEFAULT NULL,
  `status` enum('DECLINED','JOINED','LEFT','MISSED','RINGING') COLLATE utf8mb4_unicode_ci NOT NULL,
  `group_call_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKmwkdapthecfs6hf4vrsn6adf4` (`group_call_id`,`user_id`),
  KEY `idx_gcp_call` (`group_call_id`),
  KEY `idx_gcp_user` (`user_id`),
  KEY `idx_gcp_status` (`status`),
  CONSTRAINT `FK44an7av3nwekg6iy4e8lxjys2` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKodj16smkpb4a11p61k9gjpby5` FOREIGN KEY (`group_call_id`) REFERENCES `group_calls` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `group_calls` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `active_at` datetime(6) DEFAULT NULL,
  `ended_at` datetime(6) DEFAULT NULL,
  `livekit_room_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `status` enum('ACTIVE','ENDED','RINGING') COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` enum('AUDIO','VIDEO') COLLATE utf8mb4_unicode_ci NOT NULL,
  `room_id` bigint NOT NULL,
  `started_by_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKedldhplo2ujbc1jqenmm2h7jy` (`livekit_room_name`),
  KEY `idx_group_call_room` (`room_id`),
  KEY `idx_group_call_started_by` (`started_by_id`),
  KEY `idx_group_call_status` (`status`),
  KEY `idx_group_call_created_at` (`created_at`),
  CONSTRAINT `FKfps7tfe2yjdtrudwonwuwamgp` FOREIGN KEY (`started_by_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKjblwssv7rh8p38xevwrrrymys` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `livekit_sessions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `ended_at` datetime(6) DEFAULT NULL,
  `is_active` bit(1) NOT NULL,
  `livekit_room_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `started_at` datetime(6) NOT NULL,
  `type` enum('AUDIO','VIDEO') COLLATE utf8mb4_unicode_ci NOT NULL,
  `room_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKcmgv4b8g5j2gcp7rps6mueb9q` (`livekit_room_name`),
  KEY `idx_session_room` (`room_id`),
  KEY `idx_session_active` (`is_active`),
  CONSTRAINT `FK7jgd3rrf6qdtd0ey5jc43eced` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `location_points` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `accuracy` double DEFAULT NULL,
  `latitude` double NOT NULL,
  `longitude` double NOT NULL,
  `recorded_at` datetime(6) NOT NULL,
  `location_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_location_point_location` (`location_id`),
  KEY `idx_location_point_recorded` (`location_id`,`recorded_at`),
  CONSTRAINT `FK93qh0w1qlp1d9plul33qrymwy` FOREIGN KEY (`location_id`) REFERENCES `locations` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `locations` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `accuracy` double DEFAULT NULL,
  `duration_minutes` int DEFAULT NULL,
  `end_reason` enum('EXPIRED','OFFLINE','STOPPED') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `ended_at` datetime(6) DEFAULT NULL,
  `expires_at` datetime(6) DEFAULT NULL,
  `is_live` bit(1) NOT NULL,
  `last_update` datetime(6) DEFAULT NULL,
  `latitude` double NOT NULL,
  `longitude` double NOT NULL,
  `started_at` datetime(6) NOT NULL,
  `status` enum('ACTIVE','ENDED') COLLATE utf8mb4_unicode_ci NOT NULL,
  `message_id` bigint NOT NULL,
  `room_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK9oyfja18575hr5ka9ol82ii10` (`message_id`),
  KEY `idx_location_message` (`message_id`),
  KEY `idx_location_user` (`user_id`),
  KEY `idx_location_live` (`is_live`),
  KEY `idx_location_status` (`status`),
  KEY `idx_location_room` (`room_id`),
  CONSTRAINT `FK1umwejmm48t17lg93s8t3806k` FOREIGN KEY (`message_id`) REFERENCES `messages` (`id`),
  CONSTRAINT `FKdmtxqhxbtg4qt8q6u01hxj52i` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKrdjp7nlq1m9j9u3451ef78lf5` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `media` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `duration_seconds` double DEFAULT NULL,
  `encryption_iv` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `extraction_status` enum('COMPLETED','FAILED','PENDING') COLLATE utf8mb4_unicode_ci NOT NULL,
  `filename` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `image_height` int DEFAULT NULL,
  `image_width` int DEFAULT NULL,
  `is_encrypted` bit(1) NOT NULL,
  `mime_type` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `page_count` int DEFAULT NULL,
  `size` bigint NOT NULL,
  `storage_key` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `text_preview` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `thumbnail_key` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `message_id` bigint DEFAULT NULL,
  `room_id` bigint DEFAULT NULL,
  `uploader_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKev5n48h7co4kgu9xdarcqhq4t` (`message_id`),
  KEY `idx_media_message` (`message_id`),
  KEY `idx_media_uploader` (`uploader_id`),
  KEY `idx_media_room` (`room_id`),
  CONSTRAINT `FKmypr9cjqwym6g8a40p9lxrjq8` FOREIGN KEY (`uploader_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKo8qspj7lneejhuedwooe7nkj1` FOREIGN KEY (`message_id`) REFERENCES `messages` (`id`),
  CONSTRAINT `FKs4woovs69esk009ft4i1yinpu` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `message_user_deletions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `deleted_at` datetime(6) NOT NULL,
  `message_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_message_user_deletion` (`message_id`,`user_id`),
  KEY `FKa2p3froy7svejwt1v85rm8s7` (`user_id`),
  CONSTRAINT `FK6wqp1b0n0fok0igwo2elfucdh` FOREIGN KEY (`message_id`) REFERENCES `messages` (`id`),
  CONSTRAINT `FKa2p3froy7svejwt1v85rm8s7` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `messages` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `content` json NOT NULL,
  `edited_at` datetime(6) DEFAULT NULL,
  `is_deleted` bit(1) NOT NULL,
  `is_edited` bit(1) NOT NULL,
  `is_pinned` bit(1) NOT NULL,
  `pinned_at` datetime(6) DEFAULT NULL,
  `timestamp` datetime(6) NOT NULL,
  `type` enum('AUDIO','CALL','FILE','GIF','IMAGE','IMAGE_GALLERY','LIVE_LOCATION','LOCATION','POLL','SYSTEM','TEXT','VIDEO') COLLATE utf8mb4_unicode_ci NOT NULL,
  `pinned_by_user_id` bigint DEFAULT NULL,
  `room_id` bigint NOT NULL,
  `sender_id` bigint NOT NULL,
  `thread_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_message_room` (`room_id`),
  KEY `idx_message_sender` (`sender_id`),
  KEY `idx_message_timestamp` (`timestamp`),
  KEY `idx_message_thread` (`thread_id`),
  KEY `idx_message_pinned` (`is_pinned`,`room_id`),
  KEY `FKm6q04w2tkx3k4cpcivaihmmk0` (`pinned_by_user_id`),
  KEY `idx_message_room_timestamp` (`room_id`,`timestamp`),
  KEY `idx_message_room_id` (`room_id`,`id`),
  CONSTRAINT `FK4ui4nnwntodh6wjvck53dbk9m` FOREIGN KEY (`sender_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FK92hs6y8g4al98ihp4ms6nbxeq` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`),
  CONSTRAINT `FKi19qh96rd5ol2wt2qfld9klmu` FOREIGN KEY (`thread_id`) REFERENCES `messages` (`id`),
  CONSTRAINT `FKm6q04w2tkx3k4cpcivaihmmk0` FOREIGN KEY (`pinned_by_user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `poll_options` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `display_order` int NOT NULL,
  `text` varchar(200) COLLATE utf8mb4_unicode_ci NOT NULL,
  `poll_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_poll_option_poll` (`poll_id`),
  CONSTRAINT `FK1baxdjoxricfu0grc0j6821f7` FOREIGN KEY (`poll_id`) REFERENCES `polls` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `poll_votes` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `voted_at` datetime(6) NOT NULL,
  `option_id` bigint NOT NULL,
  `poll_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_poll_vote_user_poll` (`poll_id`,`user_id`),
  KEY `idx_poll_vote_option` (`option_id`),
  KEY `idx_poll_vote_user` (`user_id`),
  KEY `idx_poll_vote_poll` (`poll_id`),
  CONSTRAINT `FK3q0e7cabgif9f1t7voom07bg5` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FK974fgfa4183h12b8vns9226qs` FOREIGN KEY (`option_id`) REFERENCES `poll_options` (`id`),
  CONSTRAINT `FKmaogo469u92y072mev488em6p` FOREIGN KEY (`poll_id`) REFERENCES `polls` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `polls` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `closed_at` datetime(6) DEFAULT NULL,
  `expires_at` datetime(6) DEFAULT NULL,
  `is_anonymous` bit(1) NOT NULL,
  `is_deleted` bit(1) NOT NULL,
  `question` varchar(500) COLLATE utf8mb4_unicode_ci NOT NULL,
  `creator_id` bigint NOT NULL,
  `message_id` bigint DEFAULT NULL,
  `room_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UKk5u6n4br0ghms7byhbxmrbgui` (`message_id`),
  KEY `idx_poll_room` (`room_id`),
  KEY `idx_poll_creator` (`creator_id`),
  KEY `idx_poll_message` (`message_id`),
  CONSTRAINT `FKfby9ehwb7k9qd4tupx30lea7l` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKoh5nnojbv3k8gt737to54dx9k` FOREIGN KEY (`message_id`) REFERENCES `messages` (`id`),
  CONSTRAINT `FKpd8pcuos42v9kn9kosjw0h5pl` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `reactions` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `emoji` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `message_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_message_user` (`message_id`,`user_id`),
  KEY `idx_reaction_message` (`message_id`),
  KEY `idx_reaction_user` (`user_id`),
  CONSTRAINT `FKlmwgdoo3g3f4g0wsgc1lmwfby` FOREIGN KEY (`message_id`) REFERENCES `messages` (`id`),
  CONSTRAINT `FKqmewaibcp5bxtlqxc2cawhuln` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `room_participants` (
  `room_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`room_id`,`user_id`),
  KEY `FKry0h8u0jjq3gsyc9rvvqujek3` (`user_id`),
  CONSTRAINT `FK4mv7x9pqx10gk4dp04uv8kcj0` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`),
  CONSTRAINT `FKry0h8u0jjq3gsyc9rvvqujek3` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `rooms` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `avatar_positionx` int DEFAULT '50',
  `avatar_positiony` int DEFAULT '50',
  `avatar_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatar_zoom` double DEFAULT '1',
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `font_style` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_archived` bit(1) NOT NULL,
  `is_encrypted` bit(1) NOT NULL,
  `is_public` bit(1) NOT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `type` enum('CHANNEL','DIRECT','GROUP') COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_by_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_room_type` (`type`),
  KEY `FK77who2slitjuivp456g9w192i` (`created_by_id`),
  CONSTRAINT `FK77who2slitjuivp456g9w192i` FOREIGN KEY (`created_by_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `search_outbox` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `message_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_search_outbox_message` (`message_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `server_configuration` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `allowed_origins` varchar(1000) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `auto_archive_inactive_rooms` bit(1) NOT NULL,
  `created_at` datetime(6) DEFAULT NULL,
  `default_room_type` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `enable_encryption_by_default` bit(1) NOT NULL,
  `heartbeat_interval_seconds` int NOT NULL,
  `inactive_threshold_days` int NOT NULL,
  `max_concurrent_connections` int NOT NULL,
  `max_file_upload_sizemb` bigint NOT NULL,
  `max_message_length` int NOT NULL,
  `max_room_members` int NOT NULL,
  `max_rooms_per_user` int NOT NULL,
  `message_edit_time_limit_minutes` int NOT NULL,
  `message_retention_days` int NOT NULL,
  `message_withdraw_time_limit_minutes` int NOT NULL,
  `pending_restart_changes` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `requires_restart` bit(1) NOT NULL,
  `server_description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `server_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `server_region` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `timeout_seconds` int NOT NULL,
  `updated_at` datetime(6) DEFAULT NULL,
  `updated_by` varchar(100) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `session_participants` (
  `session_id` bigint NOT NULL,
  `user_id` bigint DEFAULT NULL,
  KEY `FKnhqjdmm96oldhughmimi7wkod` (`session_id`),
  CONSTRAINT `FKnhqjdmm96oldhughmimi7wkod` FOREIGN KEY (`session_id`) REFERENCES `livekit_sessions` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sip_call_logs` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `contact_name` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `deleted_at` datetime(6) DEFAULT NULL,
  `direction` enum('INBOUND','OUTBOUND') COLLATE utf8mb4_unicode_ci NOT NULL,
  `duration_seconds` bigint DEFAULT NULL,
  `ended_at` datetime(6) DEFAULT NULL,
  `phone_number` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `started_at` datetime(6) DEFAULT NULL,
  `status` enum('ACTIVE','BUSY','CONNECTING','DECLINED','ENDED','FAILED','INITIATING','MISSED','NO_ANSWER','RINGING') COLLATE utf8mb4_unicode_ci NOT NULL,
  `system_message_id` bigint DEFAULT NULL,
  `contact_id` bigint DEFAULT NULL,
  `matched_user_id` bigint DEFAULT NULL,
  `room_id` bigint DEFAULT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sip_call_user` (`user_id`),
  KEY `idx_sip_call_phone` (`phone_number`),
  KEY `idx_sip_call_direction` (`direction`),
  KEY `idx_sip_call_status` (`status`),
  KEY `idx_sip_call_started_at` (`started_at`),
  KEY `FK5c1bk3d16v52mys6vh218yekd` (`contact_id`),
  KEY `FKc20vhk6jp1sfmp4l0cjgs0uuy` (`matched_user_id`),
  KEY `FKbl4oupoijr0y646jttvwv3ntj` (`room_id`),
  CONSTRAINT `FK5c1bk3d16v52mys6vh218yekd` FOREIGN KEY (`contact_id`) REFERENCES `external_contacts` (`id`),
  CONSTRAINT `FKa2odw1ihh76e3umv66rjinaon` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FKbl4oupoijr0y646jttvwv3ntj` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`),
  CONSTRAINT `FKc20vhk6jp1sfmp4l0cjgs0uuy` FOREIGN KEY (`matched_user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `sip_configuration` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `active` bit(1) NOT NULL,
  `description` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `password` varchar(512) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sip_uri` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `ws_server` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `updated_by_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `FKa3r85p3s8u1jr4grxbkjnyk9o` (`updated_by_id`),
  CONSTRAINT `FKa3r85p3s8u1jr4grxbkjnyk9o` FOREIGN KEY (`updated_by_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_classifications` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `color` varchar(7) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `name` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  `sort_order` int NOT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_classification_user_id` (`user_id`),
  KEY `idx_classification_user_sort` (`user_id`,`sort_order`),
  CONSTRAINT `FKang8t1bs6lknp45jtce41y9na` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_roles` (
  `user_id` bigint NOT NULL,
  `role` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL,
  KEY `FKhfh9dx7w3ubf1co1vdev94g3f` (`user_id`),
  CONSTRAINT `FKhfh9dx7w3ubf1co1vdev94g3f` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_room_settings` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `deleted_at` datetime(6) DEFAULT NULL,
  `deleted_at_message_id` bigint DEFAULT NULL,
  `history_deleted_at` datetime(6) DEFAULT NULL,
  `history_deleted_at_message_id` bigint DEFAULT NULL,
  `is_deleted` bit(1) NOT NULL,
  `is_manually_unread` bit(1) NOT NULL,
  `is_muted` bit(1) NOT NULL,
  `is_pinned` bit(1) NOT NULL,
  `muted_at` datetime(6) DEFAULT NULL,
  `pinned_at` datetime(6) DEFAULT NULL,
  `classification_id` bigint DEFAULT NULL,
  `room_id` bigint NOT NULL,
  `user_id` bigint NOT NULL,
  `last_read_message_id` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_room_settings_user_room` (`user_id`,`room_id`),
  KEY `idx_room_settings_user_id` (`user_id`),
  KEY `idx_room_settings_room_id` (`room_id`),
  KEY `idx_room_settings_pinned` (`user_id`,`is_pinned`,`pinned_at`),
  KEY `idx_room_settings_deleted` (`user_id`,`is_deleted`),
  KEY `FK1pqly1258nflx7x93nj5ocixe` (`classification_id`),
  CONSTRAINT `FK1pqly1258nflx7x93nj5ocixe` FOREIGN KEY (`classification_id`) REFERENCES `user_classifications` (`id`),
  CONSTRAINT `FKg8fk5gjtdn92syd0vcbjbsotp` FOREIGN KEY (`room_id`) REFERENCES `rooms` (`id`),
  CONSTRAINT `FKtlseonrby03ai83svee9l0nvg` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_service_codes` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `active` bit(1) NOT NULL,
  `assigned_at` datetime(6) NOT NULL,
  `description` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `service_code` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `assigned_by_id` bigint DEFAULT NULL,
  `user_id` bigint NOT NULL,
  `sip_password` varchar(512) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_service_code_user` (`user_id`),
  KEY `idx_service_code_code` (`service_code`),
  KEY `FK1j817r1tf81kcc7klssax6vey` (`assigned_by_id`),
  CONSTRAINT `FK1j817r1tf81kcc7klssax6vey` FOREIGN KEY (`assigned_by_id`) REFERENCES `users` (`id`),
  CONSTRAINT `FK6esvb4r0nmj0ss5m72dwwj3ur` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `user_settings` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `allow_strangers_to_call` tinyint(1) DEFAULT '1',
  `audio_recording_quality` enum('HIGH','STANDARD') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `auto_download_media` enum('ALWAYS','NEVER','WIFI_ONLY') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `bandwidth_adaptation` tinyint(1) DEFAULT '1',
  `call_timeout_seconds` int DEFAULT '30',
  `data_saver_mode` tinyint(1) DEFAULT '0',
  `desktop_notifications` tinyint(1) DEFAULT '1',
  `emoji_animations` tinyint(1) DEFAULT '1',
  `emoticon_conversion` tinyint(1) DEFAULT '1',
  `enter_key_sends` tinyint(1) DEFAULT '1',
  `image_send_quality` enum('ORIGINAL','STANDARD') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `max_audio_duration_minutes` int DEFAULT '5',
  `notification_delay_seconds` int DEFAULT '3',
  `notification_display_seconds` int DEFAULT '5',
  `notification_sounds` tinyint(1) DEFAULT '1',
  `reconnect_timeout_seconds` int DEFAULT '30',
  `send_read_receipts` tinyint(1) DEFAULT '1',
  `share_audio_on_screen_share` tinyint(1) DEFAULT '0',
  `show_link_previews` tinyint(1) DEFAULT '1',
  `show_message_preview` tinyint(1) DEFAULT '1',
  `show_online_status` tinyint(1) DEFAULT '1',
  `show_typing_indicator` tinyint(1) DEFAULT '1',
  `video_resolution` enum('FHD_1080P','HD_720P','SD_360P') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `user_id` bigint NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK4bos7satl9xeqd18frfeqg6tt` (`user_id`),
  CONSTRAINT `FK8v82nj88rmai0nyck19f873dw` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `created_at` datetime(6) NOT NULL,
  `updated_at` datetime(6) NOT NULL,
  `version` bigint DEFAULT NULL,
  `avatar_positionx` int DEFAULT '50',
  `avatar_positiony` int DEFAULT '50',
  `avatar_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `avatar_zoom` double DEFAULT '1',
  `cover_photo_url` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `cover_positiony` int DEFAULT '50',
  `date_of_birth` date DEFAULT NULL,
  `display_name` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `email` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `enabled` tinyint(1) DEFAULT '1',
  `gender` enum('FEMALE','MALE','OTHER') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `is_display_name_custom` tinyint(1) DEFAULT '0',
  `keycloak_id` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `language` varchar(5) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `last_seen` datetime(6) DEFAULT NULL,
  `phone` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `status` enum('AWAY','OFFLINE','ONLINE') COLLATE utf8mb4_unicode_ci NOT NULL,
  `username` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `UK366dgrd625s5659shyen79mmw` (`keycloak_id`),
  UNIQUE KEY `UKr43af9ap4edm43mmtq01oddj6` (`username`),
  KEY `idx_user_keycloak_id` (`keycloak_id`),
  KEY `idx_user_username` (`username`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
