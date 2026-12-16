package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummarySegment.Trigger;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.Message;
import org.springframework.amqp.core.MessagePostProcessor;
import org.springframework.amqp.core.MessageProperties;
import org.springframework.amqp.core.QueueInformation;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.data.redis.core.ValueOperations;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoInteractions;
import static org.mockito.Mockito.when;

class SummaryJobPublisherTest {

    private final RabbitTemplate rabbit = mock(RabbitTemplate.class);
    private final AmqpAdmin admin = mock(AmqpAdmin.class);
    @SuppressWarnings("unchecked")
    private final RedisTemplate<String, String> redis = mock(RedisTemplate.class);
    @SuppressWarnings("unchecked")
    private final ValueOperations<String, String> values = mock(ValueOperations.class);
    private final SummaryJobPublisher publisher = new SummaryJobPublisher(rabbit, admin, redis);

    @AfterEach
    void clearSynchronization() {
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test
    void jobsRoundTripThroughTheirQueueForm() {
        assertThat(SummaryJob.decode(SummaryJob.scheduled(7).encode())).isEqualTo(SummaryJob.scheduled(7));
        assertThat(SummaryJob.decode("REGENERATE:7:42")).isEqualTo(SummaryJob.regenerate(7, 42));
        assertThat(SummaryJob.manual(7).priority()).isGreaterThan(SummaryJob.regenerate(7, 1).priority());
        assertThat(SummaryJob.regenerate(7, 1).priority()).isGreaterThan(SummaryJob.scheduled(7).priority());
        assertThatThrownBy(() -> SummaryJob.decode("REGENERATE:7")).isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> SummaryJob.decode("bogus")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void publishesWithItsPriorityAndMarksTheRoomQueued() throws Exception {
        when(redis.opsForValue()).thenReturn(values);

        publisher.publish(SummaryJob.manual(7));

        verify(values).set("summary:queued:7", "MANUAL", SummaryJobPublisher.QUEUED_TTL);
        verify(values).increment(SummaryJobPublisher.MANUAL_COUNT_KEY);
        org.mockito.ArgumentCaptor<MessagePostProcessor> processor = org.mockito.ArgumentCaptor.forClass(MessagePostProcessor.class);
        verify(rabbit).convertAndSend(eq(SummaryJobPublisher.QUEUE), eq((Object) "MANUAL:7"), processor.capture());
        Message message = processor.getValue().postProcessMessage(new Message(new byte[0], new MessageProperties()));
        assertThat(message.getMessageProperties().getPriority()).isEqualTo(9);
    }

    @Test
    void waitsForTheTransactionToCommit() {
        when(redis.opsForValue()).thenReturn(values);
        TransactionSynchronizationManager.initSynchronization();

        publisher.publish(SummaryJob.scheduled(7));
        verifyNoInteractions(rabbit);

        for (TransactionSynchronization synchronization : TransactionSynchronizationManager.getSynchronizations()) {
            synchronization.afterCommit();
        }
        verify(rabbit).convertAndSend(eq(SummaryJobPublisher.QUEUE), eq((Object) "SCHEDULED:7"),
                any(MessagePostProcessor.class));
    }

    @Test
    void finishingAManualJobClearsItsMarkers() {
        when(redis.opsForValue()).thenReturn(values);
        when(values.decrement(SummaryJobPublisher.MANUAL_COUNT_KEY)).thenReturn(0L);

        publisher.finished(SummaryJob.manual(7));

        verify(redis).delete("summary:queued:7");
        verify(redis).delete(SummaryJobPublisher.MANUAL_COUNT_KEY);
    }

    @Test
    void readsQueueDepthAndManualCount() {
        when(admin.getQueueInfo(SummaryJobPublisher.QUEUE)).thenReturn(new QueueInformation(SummaryJobPublisher.QUEUE, 12, 1));
        when(redis.opsForValue()).thenReturn(values);
        when(values.get(SummaryJobPublisher.MANUAL_COUNT_KEY)).thenReturn("3");

        assertThat(publisher.queueDepth()).isEqualTo(12);
        assertThat(publisher.manualQueuedCount()).isEqualTo(3);
    }
}
