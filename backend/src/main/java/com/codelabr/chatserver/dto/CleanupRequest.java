package com.codelabr.chatserver.dto;

/** Which maintenance cleanup steps to run; unselected steps are skipped. */
public record CleanupRequest(boolean deleteOldMessages, boolean deleteUnusedMedia, boolean archiveInactiveRooms) {
}
