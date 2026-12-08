package com.codelabr.chatserver.config;

import com.codelabr.chatserver.service.MediaExtractionService;
import com.codelabr.chatserver.service.MediaJobService;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.stereotype.Component;

/** RabbitMQ wiring for media extraction jobs ({@code app.media.extraction-mode=queue}). */
@Configuration
@ConditionalOnProperty(name = "app.media.extraction-mode", havingValue = "queue")
public class MediaJobConfig {

    @Bean
    public Queue mediaExtractionQueue() {
        return new Queue(MediaJobService.EXTRACTION_QUEUE, true);
    }

    /** Consumes extraction jobs on worker nodes only; API nodes just publish. */
    @Slf4j
    @Component
    @RequiredArgsConstructor
    @ConditionalOnExpression("'${app.media.extraction-mode:local}' == 'queue' && " + ClusterRoles.WORKER_EXPRESSION)
    static class MediaExtractionWorker {

        private final MediaExtractionService mediaExtractionService;

        @RabbitListener(queues = MediaJobService.EXTRACTION_QUEUE)
        public void onJob(String mediaId) {
            try {
                mediaExtractionService.extractFromStorage(Long.valueOf(mediaId.trim()));
            } catch (NumberFormatException e) {
                log.warn("[MediaJobs] Ignoring malformed extraction job '{}'", mediaId);
            }
        }
    }
}
