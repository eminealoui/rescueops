package tn.esprit.rescueops.dispatch.messaging;

import org.springframework.amqp.core.*;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import tn.esprit.rescueops.common.event.RescueOpsAmqpAutoConfiguration;

/**
 * Configuration des files RabbitMQ pour ms-dispatch.
 * <p>
 * Déclare la file durable {@code ms-dispatch.incident.priorise} et la lie
 * à l'exchange commun {@code rescueops.events} avec la routing key {@code incident.priorise}.
 * En cas d'échec répété, les messages sont envoyés vers la dead-letter queue (.dlq).
 */
@Configuration
public class MessagingConfig {

    public static final String QUEUE_INCIDENT_PRIORISE = "ms-dispatch.incident.priorise";
    public static final String QUEUE_DLQ = QUEUE_INCIDENT_PRIORISE + ".dlq";

    @Bean
    Queue queueIncidentPriorise() {
        return QueueBuilder.durable(QUEUE_INCIDENT_PRIORISE)
                .deadLetterExchange(RescueOpsAmqpAutoConfiguration.DEAD_LETTER_EXCHANGE)
                .deadLetterRoutingKey(QUEUE_DLQ)
                .build();
    }

    @Bean
    Queue queueDlqIncidentPriorise() {
        return QueueBuilder.durable(QUEUE_DLQ).build();
    }

    @Bean
    Binding bindingIncidentPriorise(Queue queueIncidentPriorise, TopicExchange rescueOpsEventsExchange) {
        return BindingBuilder.bind(queueIncidentPriorise)
                .to(rescueOpsEventsExchange)
                .with("incident.priorise");
    }

    // ── mission.terminee (ms-intervention) : termine l'affectation, la ressource redevient affectable ──

    public static final String QUEUE_MISSION_TERMINEE = "ms-dispatch.mission-terminee";
    public static final String QUEUE_MISSION_TERMINEE_DLQ = QUEUE_MISSION_TERMINEE + ".dlq";

    @Bean
    Queue queueMissionTerminee() {
        return QueueBuilder.durable(QUEUE_MISSION_TERMINEE)
                .deadLetterExchange(RescueOpsAmqpAutoConfiguration.DEAD_LETTER_EXCHANGE)
                .deadLetterRoutingKey(QUEUE_MISSION_TERMINEE_DLQ)
                .build();
    }

    @Bean
    Queue queueDlqMissionTerminee() {
        return QueueBuilder.durable(QUEUE_MISSION_TERMINEE_DLQ).build();
    }

    @Bean
    Binding bindingMissionTerminee(Queue queueMissionTerminee, TopicExchange rescueOpsEventsExchange) {
        return BindingBuilder.bind(queueMissionTerminee).to(rescueOpsEventsExchange).with("mission.terminee");
    }

    @Bean
    Binding bindingDlqMissionTerminee(Queue queueDlqMissionTerminee, DirectExchange rescueOpsEventsDlx) {
        return BindingBuilder.bind(queueDlqMissionTerminee).to(rescueOpsEventsDlx).with(QUEUE_MISSION_TERMINEE_DLQ);
    }

    @Bean
    Binding bindingDlqIncidentPriorise(Queue queueDlqIncidentPriorise, DirectExchange rescueOpsEventsDlx) {
        return BindingBuilder.bind(queueDlqIncidentPriorise)
                .to(rescueOpsEventsDlx)
                .with(QUEUE_DLQ);
    }
}
