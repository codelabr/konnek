-- Server configuration keeps only settings the application applies. Rooms are created with an explicit type (the
-- admin portal asks for it; the chat client creates groups and channels through their own endpoints), rooms are not
-- encrypted by default, and there is no server description.
ALTER TABLE server_configuration
    DROP COLUMN server_description,
    DROP COLUMN default_room_type,
    DROP COLUMN enable_encryption_by_default;

-- SIP: every extension registers with its own password (user_service_codes.sip_password); the SIP configuration has
-- no shared password.
ALTER TABLE sip_configuration DROP COLUMN password;
