package tn.esprit.rescueops.training.service;

import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import tn.esprit.rescueops.common.event.RescueOpsEvent;
import tn.esprit.rescueops.common.event.RescueOpsAmqpAutoConfiguration;
import tn.esprit.rescueops.training.domain.CertificationEventOutbox;
import tn.esprit.rescueops.training.event.CertificationMajPayload;
import tn.esprit.rescueops.training.repository.CertificationEventOutboxRepository;

import java.time.Clock;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.ExecutionException;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;

@Service
public class CertificationEventPublisher {

    public static final String ROUTING_KEY = "certification.maj";
    private static final int BATCH_SIZE = 20;

    private final CertificationEventOutboxRepository outbox;
    private final RabbitTemplate rabbit;
    private final Clock clock;
    private final long confirmTimeoutMs;

    public CertificationEventPublisher(CertificationEventOutboxRepository outbox, RabbitTemplate rabbit,
                                       Clock clock,
                                       @org.springframework.beans.factory.annotation.Value(
                                               "${rescueops.training.events.confirm-timeout-ms:5000}") long confirmTimeoutMs) {
        this.outbox = outbox;
        this.rabbit = rabbit;
        this.clock = clock;
        this.confirmTimeoutMs = confirmTimeoutMs;
    }

    /** Publishes committed outbox rows and marks them only after RabbitMQ confirms routing. */
    @Transactional
    public int publierEnAttente() {
        List<CertificationEventOutbox> pending = outbox.findPendingForUpdate(PageRequest.of(0, BATCH_SIZE));
        for (CertificationEventOutbox row : pending) {
            var certification = row.getCertification();
            var evaluation = certification.getEvaluation();
            var payload = new CertificationMajPayload(
                    certification.getId(),
                    UUID.fromString(certification.getTitulaireUserId()),
                    evaluation.getId(),
                    evaluation.getFormation().getId(),
                    certification.getValideJusquAu(),
                    row.getAction());
            var event = new RescueOpsEvent<>(row.getId(), ROUTING_KEY, 1, row.getCreeLe(),
                    row.getCorrelationId(), payload);
            publierEtConfirmer(row, event);
            row.setPublieLe(java.time.Instant.now(clock));
        }
        return pending.size();
    }

    private void publierEtConfirmer(CertificationEventOutbox row, RescueOpsEvent<CertificationMajPayload> event) {
        CorrelationData correlation = new CorrelationData(row.getId().toString());
        try {
            rabbit.convertAndSend(RescueOpsAmqpAutoConfiguration.EVENTS_EXCHANGE, ROUTING_KEY, event, correlation);
            CorrelationData.Confirm confirm = correlation.getFuture()
                    .get(confirmTimeoutMs, TimeUnit.MILLISECONDS);
            if (!confirm.ack() || correlation.getReturned() != null) {
                throw new IllegalStateException("RabbitMQ n'a pas confirmé le routage de certification.maj");
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Publication RabbitMQ interrompue", interrupted);
        } catch (ExecutionException | TimeoutException failure) {
            throw new IllegalStateException("RabbitMQ n'a pas confirmé certification.maj", failure);
        }
    }
}
