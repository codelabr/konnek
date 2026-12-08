package com.codelabr.chatserver.service;

import com.codelabr.chatserver.repository.RoomRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Room membership checks backed by a Redis set per room ({@code room:members:{roomId}}), loaded from the database
 * on a miss. Membership is checked on nearly every request and STOMP SUBSCRIBE, so this removes one DB query from
 * each of them.
 *
 * Correctness rules (this is an authorization check):
 * <ul>
 *   <li>Every membership change invalidates the room's set after the transaction commits
 *       ({@link RoomMembershipListener} → {@link RoomMembershipCache}); the TTL only bounds a missed invalidation.</li>
 *   <li>Any Redis problem falls back to the database, never to "allow".</li>
 * </ul>
 */
@Slf4j
@Service
@RequiredArgsConstructor
public class RoomMembershipService {

    // Marks a cached room with no members, so empty rooms are cached too
    private static final String EMPTY_MARKER = "-";

    private final RedisTemplate<String, String> redisTemplate;
    private final RoomRepository roomRepository;

    public boolean isMember(Long roomId, Long userId) {
        if (roomId == null || userId == null) {
            return false;
        }
        String key = RoomMembershipCache.key(roomId);
        try {
            Boolean member = redisTemplate.opsForSet().isMember(key, userId.toString());
            if (Boolean.TRUE.equals(member)) {
                return true;
            }
            if (Boolean.TRUE.equals(redisTemplate.hasKey(key))) {
                return false;
            }
            return loadAndCache(key, roomId).contains(userId);
        } catch (RuntimeException e) {
            log.warn("[Membership] Redis unavailable, checking room {} in the database: {}", roomId, e.getMessage());
            return roomRepository.isUserInRoom(roomId, userId);
        }
    }

    private List<Long> loadAndCache(String key, Long roomId) {
        List<Long> memberIds = roomRepository.findParticipantIds(roomId);
        String[] values = memberIds.isEmpty()
                ? new String[]{EMPTY_MARKER}
                : memberIds.stream().map(String::valueOf).toArray(String[]::new);
        redisTemplate.opsForSet().add(key, values);
        redisTemplate.expire(key, RoomMembershipCache.TTL);
        return memberIds;
    }
}
