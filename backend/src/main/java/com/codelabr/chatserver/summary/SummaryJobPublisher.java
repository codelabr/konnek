package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.domain.RoomSummarySegment.Trigger;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.core.AmqpAdmin;
import org.springframework.amqp.core.QueueInformation;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

import java.time.Duration;

/**
 * Puts summary jobs on {@link #QUEUE} (after the current transaction commits, when there is one) and keeps two
 * Redis markers the API reads: {@code summary:queued:{roomId}} while a job for the room is waiting or running,
 * and {@code summary:manual-queued}, the number of waiting manual jobs.
 */
@Slf4j
@Component
@RequiredArgsConstructor
public class SummaryJobPublisher {

    public static final String QUEUE = "konnek.summary.generate";
    public static final String DEAD_LETTER_QUEUE = QUEUE + ".dlq";

    static final String QUEUED_KEY_PREFIX = "summary:queued:";
    static final String MANUAL_COUNT_KEY = "summary:manual-queued";
    /** A job lost by the broker stops blocking its room after this. */
    static final Duration QUEUED_TTL = Duration.ofMinutes(30);

    private final RabbitTemplate rabbitTemplate;
    private final AmqpAdmin amqpAdmin;
    private final RedisTemplate<String, String> redisTemplate;

    public void publish(SummaryJob job) {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            dispatch(job);
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                dispatch(job);
            }
        });
    }

    private void dispatch(SummaryJob job) {
        try {
            redisTemplate.opsForValue().set(QUEUED_KEY_PREFIX + job.roomId(), job.trigger().name(), QUEUED_TTL);
            if (job.trigger() == Trigger.MANUAL) {
                redisTemplate.opsForValue().increment(MANUAL_COUNT_KEY);
                redisTemplate.expire(MANUAL_COUNT_KEY, QUEUED_TTL);
            }
            rabbitTemplate.convertAndSend(QUEUE, job.encode(), message -> {
                message.getMessageProperties().setPriority(job.priority());
                return message;
            });
        } catch (RuntimeException e) {
            log.warn("[Summary] Could not queue {}: {}", job.encode(), e.getMessage());
            finished(job);
        }
    }

    /** A job for the room is waiting or running. */
    public boolean isQueued(long roomId) {
        try {
            return Boolean.TRUE.equals(redisTemplate.hasKey(QUEUED_KEY_PREFIX + roomId));
        } catch (RuntimeException e) {
            log.warn("[Summary] Queued marker unavailable: {}", e.getMessage());
            return false;
        }
    }

    /** Manual jobs waiting or running, across the cluster. */
    public long manualQueuedCount() {
        try {
            String value = redisTemplate.opsForValue().get(MANUAL_COUNT_KEY);
            return value == null ? 0 : Math.max(0, Long.parseLong(value));
        } catch (RuntimeException e) {
            log.warn("[Summary] Manual job count unavailable: {}", e.getMessage());
            return 0;
        }
    }

    /** Messages waiting on the queue; 0 when the broker cannot be asked. */
    public long queueDepth() {
        try {
            QueueInformation info = amqpAdmin.getQueueInfo(QUEUE);
            return info == null ? 0 : info.getMessageCount();
        } catch (RuntimeException e) {
            log.warn("[Summary] Queue depth unavailable: {}", e.getMessage());
            return 0;
        }
    }

    /** Clears the markers once a job is done, whatever its outcome. */
    public void finished(SummaryJob job) {
        try {
            redisTemplate.delete(QUEUED_KEY_PREFIX + job.roomId());
            if (job.trigger() == Trigger.MANUAL) {
                Long left = redisTemplate.opsForValue().decrement(MANUAL_COUNT_KEY);
                if (left != null && left <= 0) {
                    redisTemplate.delete(MANUAL_COUNT_KEY);
                }
            }
        } catch (RuntimeException e) {
            log.warn("[Summary] Could not clear the markers of {}: {}", job.encode(), e.getMessage());
        }
    }
}
