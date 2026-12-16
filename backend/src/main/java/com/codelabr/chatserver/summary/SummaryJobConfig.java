package com.codelabr.chatserver.summary;

import com.codelabr.chatserver.config.ClusterRoles;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.amqp.core.Queue;
import org.springframework.amqp.core.QueueBuilder;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.amqp.rabbit.config.SimpleRabbitListenerContainerFactory;
import org.springframework.amqp.rabbit.connection.ConnectionFactory;
import org.springframework.boot.amqp.autoconfigure.SimpleRabbitListenerContainerFactoryConfigurer;
import org.springframework.boot.autoconfigure.condition.ConditionalOnExpression;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.stereotype.Component;

/**
 * RabbitMQ wiring for summary jobs, present only when an LLM is configured. The queue is a priority queue;
 * a job whose handler throws goes to the dead-letter queue instead of being retried forever (LLM failures are
 * handled inside the job with backoff). Workers consume with {@code LLM_MAX_CONCURRENCY} consumers, one message
 * at a time each, which is what throttles the model.
 */
@Configuration
@ConditionalOnExpression(SummaryJobConfig.LLM_CONFIGURED)
public class SummaryJobConfig {

    static final String LLM_CONFIGURED = "!'${app.summary.llm.base-url:}'.isBlank()";
    static final int MAX_PRIORITY = 10;

    @Bean
    public Queue summaryJobQueue() {
        return QueueBuilder.durable(SummaryJobPublisher.QUEUE)
                .maxPriority(MAX_PRIORITY)
                .deadLetterExchange("")
                .deadLetterRoutingKey(SummaryJobPublisher.DEAD_LETTER_QUEUE)
                .build();
    }

    @Bean
    public Queue summaryJobDeadLetterQueue() {
        return QueueBuilder.durable(SummaryJobPublisher.DEAD_LETTER_QUEUE).build();
    }

    @Bean
    public SimpleRabbitListenerContainerFactory summaryListenerContainerFactory(
            SimpleRabbitListenerContainerFactoryConfigurer configurer, ConnectionFactory connectionFactory,
            SummaryProperties properties) {
        SimpleRabbitListenerContainerFactory factory = new SimpleRabbitListenerContainerFactory();
        configurer.configure(factory, connectionFactory);
        int consumers = Math.max(1, properties.getMaxConcurrency());
        factory.setConcurrentConsumers(consumers);
        factory.setMaxConcurrentConsumers(consumers);
        factory.setPrefetchCount(1);
        factory.setDefaultRequeueRejected(false);
        return factory;
    }

    /** Runs summary jobs on worker nodes only; API nodes just publish. */
    @Slf4j
    @Component
    @RequiredArgsConstructor
    @ConditionalOnExpression(LLM_CONFIGURED + " && " + ClusterRoles.WORKER_EXPRESSION)
    static class SummaryJobWorker {

        private final RoomSummaryGenerator generator;

        @RabbitListener(queues = SummaryJobPublisher.QUEUE, containerFactory = "summaryListenerContainerFactory")
        public void onJob(String payload) {
            SummaryJob job;
            try {
                job = SummaryJob.decode(payload);
            } catch (IllegalArgumentException e) {
                log.warn("[Summary] Ignoring malformed job '{}'", payload);
                return;
            }
            generator.generate(job);
        }
    }
}
