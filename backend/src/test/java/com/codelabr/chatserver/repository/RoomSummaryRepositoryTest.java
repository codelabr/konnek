package com.codelabr.chatserver.repository;

import com.codelabr.chatserver.domain.RoomSummarySegment;
import com.codelabr.chatserver.domain.RoomSummaryState;
import com.codelabr.chatserver.support.AbstractMySqlRepositoryTest;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class RoomSummaryRepositoryTest extends AbstractMySqlRepositoryTest {

    @Autowired
    private RoomSummarySegmentRepository segmentRepository;

    @Autowired
    private RoomSummaryStateRepository stateRepository;

    @Test
    void storesSegmentsWithTheirJsonContentAndFindsTheLatestReadyOne() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);

        segmentRepository.saveAndFlush(segment(room, 0L, 10L, RoomSummarySegment.Status.READY));
        segmentRepository.saveAndFlush(segment(room, 10L, 20L, RoomSummarySegment.Status.READY));
        segmentRepository.saveAndFlush(segment(room, 20L, 30L, RoomSummarySegment.Status.STALE));

        RoomSummarySegment latest = segmentRepository
                .findFirstByRoomIdAndStatusOrderByToMessageIdDesc(room, RoomSummarySegment.Status.READY)
                .orElseThrow();
        assertThat(latest.getToMessageId()).isEqualTo(20L);
        assertThat(latest.getContent()).containsEntry("overview", "Discussed the release.");
        assertThat(latest.getContent().get("decisions")).isEqualTo(List.of("Ship on Friday"));
        assertThat(segmentRepository.findByRoomIdAndToMessageId(room, 30L)).isPresent();
    }

    @Test
    void aRoomCannotHaveTwoSegmentsEndingAtTheSameMessage() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);
        segmentRepository.saveAndFlush(segment(room, 0L, 10L, RoomSummarySegment.Status.READY));

        assertThatThrownBy(() -> segmentRepository.saveAndFlush(segment(room, 5L, 10L, RoomSummarySegment.Status.READY)))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void stateHasOneRowPerRoomWithDefaults() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);

        stateRepository.saveAndFlush(RoomSummaryState.builder().roomId(room).build());

        RoomSummaryState state = stateRepository.findByRoomId(room).orElseThrow();
        assertThat(state.getLastSummarizedMessageId()).isZero();
        assertThat(state.getConsecutiveFailures()).isZero();
        assertThatThrownBy(() -> stateRepository.saveAndFlush(RoomSummaryState.builder().roomId(room).build()))
                .isInstanceOf(DataIntegrityViolationException.class);
    }

    @Test
    void deletingARoomDeletesItsSummaries() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);
        segmentRepository.saveAndFlush(segment(room, 0L, 10L, RoomSummarySegment.Status.READY));
        stateRepository.saveAndFlush(RoomSummaryState.builder().roomId(room).lastSummarizedMessageId(10L).build());

        jdbc.update("DELETE FROM room_participants WHERE room_id = ?", room);
        jdbc.update("DELETE FROM rooms WHERE id = ?", room);

        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM room_summary_segments WHERE room_id = ?",
                Integer.class, room)).isZero();
        assertThat(jdbc.queryForObject("SELECT COUNT(*) FROM room_summary_state WHERE room_id = ?",
                Integer.class, room)).isZero();
    }

    @Test
    void existingRowsGetTheSummaryDefaults() {
        long alice = insertUser("alice");
        long room = insertGroupRoom(alice, alice);

        assertThat(jdbc.queryForObject("SELECT summaries_disabled FROM rooms WHERE id = ?", Boolean.class, room))
                .isFalse();
    }

    private static RoomSummarySegment segment(long roomId, long from, long to, RoomSummarySegment.Status status) {
        return RoomSummarySegment.builder()
                .roomId(roomId)
                .fromMessageId(from)
                .toMessageId(to)
                .firstMessageAt(Instant.parse("2026-12-16T09:00:00Z"))
                .lastMessageAt(Instant.parse("2026-12-16T09:30:00Z"))
                .messageCount((int) (to - from))
                .content(Map.of("overview", "Discussed the release.", "decisions", List.of("Ship on Friday")))
                .language("en")
                .status(status)
                .triggerType(RoomSummarySegment.Trigger.SCHEDULED)
                .model("qwen2.5:7b-instruct")
                .promptVersion("1")
                .build();
    }
}
