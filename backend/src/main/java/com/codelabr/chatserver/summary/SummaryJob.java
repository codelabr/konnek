package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummarySegment.Trigger;

/**
 * A queued summary job: summarize a room's new messages, or regenerate one stale segment ({@code segmentId}).
 * On the queue it is the text {@code TRIGGER:roomId[:segmentId]}.
 */
public record SummaryJob(long roomId, Trigger trigger, Long segmentId) {

    public static SummaryJob scheduled(long roomId) {
        return new SummaryJob(roomId, Trigger.SCHEDULED, null);
    }

    public static SummaryJob manual(long roomId) {
        return new SummaryJob(roomId, Trigger.MANUAL, null);
    }

    public static SummaryJob regenerate(long roomId, long segmentId) {
        return new SummaryJob(roomId, Trigger.REGENERATE, segmentId);
    }

    /** Queue priority (0–10): a click is not stuck behind a scheduled backlog. */
    public int priority() {
        return switch (trigger) {
            case MANUAL -> 9;
            case REGENERATE -> 5;
            case SCHEDULED -> 1;
        };
    }

    public String encode() {
        return trigger + ":" + roomId + (segmentId != null ? ":" + segmentId : "");
    }

    /** Parses {@link #encode()}; throws {@link IllegalArgumentException} for anything else. */
    public static SummaryJob decode(String payload) {
        String[] parts = payload == null ? new String[0] : payload.trim().split(":");
        if (parts.length < 2 || parts.length > 3) {
            throw new IllegalArgumentException("Malformed summary job: " + payload);
        }
        Trigger trigger = Trigger.valueOf(parts[0]);
        long roomId = Long.parseLong(parts[1]);
        Long segmentId = parts.length == 3 ? Long.valueOf(parts[2]) : null;
        if ((trigger == Trigger.REGENERATE) != (segmentId != null)) {
            throw new IllegalArgumentException("Malformed summary job: " + payload);
        }
        return new SummaryJob(roomId, trigger, segmentId);
    }
}
