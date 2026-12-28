package tn.esprit.rescueops.training.service;

import org.slf4j.LoggerFactory;
import org.slf4j.Logger;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.amqp.rabbit.connection.CorrelationData;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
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

    private static final Logger log = LoggerFactory.getLogger(CertificationEventPublisher.class);

    public static final String ROUTING_KEY = "certification.maj";
    private static final int BATCH_SIZE = 20;

    private final CertificationEventOutboxRepository outbox;
    private final RabbitTemplate rabbit;
    private final Clock clock;
    private final long confirmTimeoutMs;
    private final TransactionTemplate transaction;

    public CertificationEventPublisher(CertificationEventOutboxRepository outbox, RabbitTemplate rabbit,
                                       Clock clock, PlatformTransactionManager transactions,
                                       @org.springframework.beans.factory.annotation.Value(
                                               "${rescueops.training.events.confirm-timeout-ms:5000}") long confirmTimeoutMs) {
        this.outbox = outbox;
        this.rabbit = rabbit;
        this.clock = clock;
        this.confirmTimeoutMs = confirmTimeoutMs;
        this.transaction = new TransactionTemplate(transactions);
    }

    /**
     * Chaque événement est verrouillé, publié et marqué dans sa propre transaction : une panne du broker
     * n'annule pas les envois déjà confirmés. Elle interrompt le lot, repris au passage suivant.
     */
    public int publierEnAttente() {
        int publies = 0;
        while (publies < BATCH_SIZE && Boolean.TRUE.equals(transaction.execute(status -> publierProchain()))) {
            publies++;
        }
        return publies;
    }

    private boolean publierProchain() {
        List<CertificationEventOutbox> pending = outbox.findPendingForUpdate(PageRequest.of(0, 1));
        if (pending.isEmpty()) {
            return false;
        }
        CertificationEventOutbox row = pending.getFirst();
        var certification = row.getCertification();
        var evaluation = certification.getEvaluation();
        var payload = new CertificationMajPayload(
                certification.getId(),
                UUID.fromString(certification.getTitulaireUserId()),
                evaluation.getId(),
                evaluation.getFormation().getId(),
                certification.getValideJusquAu(),
                row.getAction());
        publierEtConfirmer(row, new RescueOpsEvent<>(row.getId(), ROUTING_KEY, 1, row.getCreeLe(),
                row.getCorrelationId(), payload));
        row.setPublieLe(java.time.Instant.now(clock));
        return true;
    }

    private void publierEtConfirmer(CertificationEventOutbox row, RescueOpsEvent<CertificationMajPayload> event) {
        CorrelationData correlation = new CorrelationData(row.getId().toString());
        try {
            rabbit.convertAndSend(RescueOpsAmqpAutoConfiguration.EVENTS_EXCHANGE, ROUTING_KEY, event, correlation);
            CorrelationData.Confirm confirm = correlation.getFuture()
                    .get(confirmTimeoutMs, TimeUnit.MILLISECONDS);
            if (!confirm.ack()) {
                throw new IllegalStateException("RabbitMQ a refusé certification.maj");
            }
            if (correlation.getReturned() != null) {
                // Le broker a accepté l'événement, mais aucun service n'est abonné : rejouer n'y changerait rien.
                log.warn("certification.maj {} publié sans abonné; l'état reste consultable par l'API.", row.getId());
            }
        } catch (InterruptedException interrupted) {
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Publication RabbitMQ interrompue", interrupted);
        } catch (ExecutionException | TimeoutException failure) {
            throw new IllegalStateException("RabbitMQ n'a pas confirmé certification.maj", failure);
        }
    }
}
