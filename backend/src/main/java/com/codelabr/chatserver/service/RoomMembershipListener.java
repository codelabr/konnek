package com.codelabr.chatserver.service;

import com.codelabr.chatserver.domain.Room;
import jakarta.persistence.PostPersist;
import jakarta.persistence.PostRemove;
import jakarta.persistence.PostUpdate;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;

/**
 * Keeps the room membership cache correct: any change to a room (including its participants, which
 * bumps the room's @Version) drops the cached member set once the transaction commits.
 */
@Component
@RequiredArgsConstructor
public class RoomMembershipListener {

    private final RoomMembershipCache roomMembershipCache;

    @PostPersist
    @PostUpdate
    @PostRemove
    public void onChange(Room room) {
        roomMembershipCache.invalidateAfterCommit(room.getId());
    }
}
