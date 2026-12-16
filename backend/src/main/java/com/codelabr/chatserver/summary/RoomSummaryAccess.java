package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.Room;
import com.codelabr.chatserver.domain.User;
import com.codelabr.chatserver.domain.UserSettings;
import com.codelabr.chatserver.exception.ResourceNotFoundException;
import com.codelabr.chatserver.repository.RoomRepository;
import com.codelabr.chatserver.repository.UserSettingsRepository;
import com.codelabr.chatserver.service.RoomMembershipService;
import com.codelabr.chatserver.service.UserService;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Who is asking about a room's summaries and what they may do. A room the caller is not in is reported as not
 * found, like every other room endpoint.
 */
@Component
@RequiredArgsConstructor
public class RoomSummaryAccess {

    private final UserService userService;
    private final RoomRepository roomRepository;
    private final RoomMembershipService roomMembershipService;
    private final UserSettingsRepository userSettingsRepository;

    public record Context(User user, Room room, UserSettings settings, boolean member) {

        public boolean isAdmin() {
            return user.getRoles() != null && user.getRoles().contains(User.UserRole.KONNEK_ADMIN);
        }

        /** The caller turned summaries on for this room's type. */
        public boolean enabledForUser() {
            return enabledFor(settings, room.getType());
        }

        /**
         * Who may turn summaries on or off for the room: either participant of a direct room (the other one may
         * never have opted in), the creator of a group or channel, and Konnek admins.
         */
        public boolean canManage() {
            if (isAdmin()) {
                return true;
            }
            if (!member) {
                return false;
            }
            return room.getType() == Room.RoomType.DIRECT
                    || (room.getCreatedBy() != null && room.getCreatedBy().getId().equals(user.getId()));
        }
    }

    static boolean enabledFor(UserSettings settings, Room.RoomType type) {
        if (settings == null || !Boolean.TRUE.equals(settings.getSummaryEnabled())) {
            return false;
        }
        return switch (type) {
            case DIRECT -> Boolean.TRUE.equals(settings.getSummaryDirect());
            case GROUP -> Boolean.TRUE.equals(settings.getSummaryGroup());
            case CHANNEL -> Boolean.TRUE.equals(settings.getSummaryChannel());
        };
    }

    /** Resolves the caller and the room; 404 unless the caller is a member (or an admin, when allowed). */
    public Context resolve(String keycloakId, Long roomId, boolean allowAdminOutsideRoom) {
        User user = userService.findByKeycloakId(keycloakId);
        Room room = roomRepository.findById(roomId).orElseThrow(() -> new ResourceNotFoundException("Room", roomId));
        boolean member = roomMembershipService.isMember(roomId, user.getId());
        UserSettings settings = userSettingsRepository.findByUserId(user.getId()).orElse(null);
        Context context = new Context(user, room, settings, member);
        if (!member && !(allowAdminOutsideRoom && context.isAdmin())) {
            throw new ResourceNotFoundException("Room", roomId);
        }
        return context;
    }
}
