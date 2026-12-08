-- Calls keep their LiveKit room name on calls / group_calls; there is no separate LiveKit session per chat room.
DROP TABLE session_participants;
DROP TABLE livekit_sessions;
