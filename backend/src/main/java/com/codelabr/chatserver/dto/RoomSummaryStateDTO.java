package com.codelabr.chatserver.dto;

import lombok.AllArgsConstructor;
import lombok.Builder;
import lombok.Data;
import lombok.NoArgsConstructor;

import java.time.Instant;

/** Where a room's summaries stand for the caller; drives the Summary panel and its "Summarize now" button. */
@Data
@Builder
@NoArgsConstructor
@AllArgsConstructor
public class RoomSummaryStateDTO {

    /** The server has summaries on and an LLM configured. */
    private boolean available;
    /** The caller has summaries on for this room's type. */
    private boolean enabledForUser;
    /** Summaries are turned off for this room. */
    private boolean roomDisabled;
    /** The caller may turn summaries on or off for this room. */
    private boolean canManage;
    /** Summarizable messages not yet in a summary. */
    private long pendingMessages;
    /** A summary job for the room is waiting or running. */
    private boolean queued;
    /** When the next scheduled summary can run (null when not enough new messages). */
    private Instant nextScheduledAt;
    /** "Summarize now" is blocked for the room until then (null when not). */
    private Instant cooldownUntil;
    /** "Summarize now" limits per user; 0 per hour hides the button. */
    private int manualPerHour;
    private int manualPerDay;
    /** New messages needed before "Summarize now" does any work. */
    private int manualMinNewMessages;
}
