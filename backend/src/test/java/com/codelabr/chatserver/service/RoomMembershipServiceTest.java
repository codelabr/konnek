package com.codelabr.chatserver.service;

import com.codelabr.chatserver.repository.RoomRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.RedisConnectionFailureException;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.SetOperations;

import java.time.Duration;
import java.util.List;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class RoomMembershipServiceTest {

    private RedisTemplate<String, String> redis;
    private SetOperations<String, String> sets;
    private RoomRepository rooms;
    private RoomMembershipService service;

    @BeforeEach
    @SuppressWarnings("unchecked")
    void setUp() {
        redis = mock(RedisTemplate.class);
        sets = mock(SetOperations.class);
        rooms = mock(RoomRepository.class);
        when(redis.opsForSet()).thenReturn(sets);
        service = new RoomMembershipService(redis, rooms);
    }

    @Test
    void cachedMemberIsAllowedWithoutTheDatabase() {
        when(sets.isMember("room:members:1", "7")).thenReturn(true);

        assertThat(service.isMember(1L, 7L)).isTrue();
        verify(rooms, never()).findParticipantIds(any());
    }

    @Test
    void cachedRoomWithoutTheUserIsDenied() {
        when(sets.isMember("room:members:1", "8")).thenReturn(false);
        when(redis.hasKey("room:members:1")).thenReturn(true);

        assertThat(service.isMember(1L, 8L)).isFalse();
        verify(rooms, never()).findParticipantIds(any());
    }

    @Test
    void cacheMissLoadsFromTheDatabaseAndCachesWithTtl() {
        when(sets.isMember(anyString(), anyString())).thenReturn(false);
        when(redis.hasKey("room:members:1")).thenReturn(false);
        when(rooms.findParticipantIds(1L)).thenReturn(List.of(7L, 9L));

        assertThat(service.isMember(1L, 9L)).isTrue();
        assertThat(service.isMember(1L, 8L)).isFalse();
        verify(sets, org.mockito.Mockito.atLeastOnce()).add("room:members:1", "7", "9");
        verify(redis, org.mockito.Mockito.atLeastOnce()).expire("room:members:1", Duration.ofMinutes(5));
    }

    @Test
    void redisFailureFallsBackToTheDatabaseNeverToAllow() {
        when(sets.isMember(anyString(), anyString())).thenThrow(new RedisConnectionFailureException("down"));
        when(rooms.isUserInRoom(1L, 8L)).thenReturn(false);
        when(rooms.isUserInRoom(1L, 7L)).thenReturn(true);

        assertThat(service.isMember(1L, 8L)).isFalse();
        assertThat(service.isMember(1L, 7L)).isTrue();
    }

    @Test
    void nullIdsAreNeverMembers() {
        assertThat(service.isMember(null, 1L)).isFalse();
        assertThat(service.isMember(1L, null)).isFalse();
    }
}
