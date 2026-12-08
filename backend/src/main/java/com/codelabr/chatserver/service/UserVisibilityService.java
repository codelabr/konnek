package com.codelabr.chatserver.service;

import com.codelabr.chatserver.dto.RoomDTO;
import com.codelabr.chatserver.dto.UserDTO;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.util.Collection;
import java.util.List;
import java.util.Set;

/**
 * Who may see a user's contact details (phone, email, date of birth) and account internals:
 * the user themselves, their friends, and people they share a room with. Everyone else — strangers
 * found through search, lookups by id, public-channel listings — gets the public profile only
 * (name, avatar, status, roles), so the directory cannot be harvested by enumerating ids.
 */
@Service
@RequiredArgsConstructor
public class UserVisibilityService {

    private final ContactCacheService contactCacheService;

    public UserDTO forViewer(UserDTO user, Long viewerId) {
        if (user == null || user.getId() == null || user.getId().equals(viewerId)) {
            return user;
        }
        Set<Long> contacts = contactsOf(viewerId);
        return contacts.contains(user.getId()) ? user : user.withoutPrivateFields();
    }

    public List<UserDTO> forViewer(List<UserDTO> users, Long viewerId) {
        if (users == null || users.isEmpty()) {
            return users;
        }
        Set<Long> contacts = contactsOf(viewerId);
        users.stream()
                .filter(u -> u.getId() != null && !u.getId().equals(viewerId) && !contacts.contains(u.getId()))
                .forEach(UserDTO::withoutPrivateFields);
        return users;
    }

    private Set<Long> contactsOf(Long viewerId) {
        Set<Long> contacts = contactCacheService.getUserContacts(viewerId);
        return contacts != null ? contacts : Set.of();
    }

    /** Public listings (e.g. channel discovery) never carry private fields, whoever is viewing. */
    public void stripPrivateFields(Collection<UserDTO> users) {
        if (users != null) {
            users.forEach(UserDTO::withoutPrivateFields);
        }
    }

    public void stripPrivateFields(RoomDTO room) {
        if (room == null) {
            return;
        }
        if (room.getCreatedBy() != null) {
            room.getCreatedBy().withoutPrivateFields();
        }
        stripPrivateFields(room.getParticipants());
    }
}
