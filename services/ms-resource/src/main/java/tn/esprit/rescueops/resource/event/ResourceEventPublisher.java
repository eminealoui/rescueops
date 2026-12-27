package tn.esprit.rescueops.resource.event;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.AmqpException;
import org.springframework.amqp.rabbit.core.RabbitTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import tn.esprit.rescueops.common.event.RescueOpsEvent;
import tn.esprit.rescueops.resource.domain.StatutReservation;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Publie ressource.reservee et ressource.liberee sur rescueops.events, SEULEMENT après le commit en base :
 * une réservation annulée par un rollback n'est jamais annoncée. Payload : uniquement des identifiants.
 */
@Component
public class ResourceEventPublisher {

    private static final Logger log = LoggerFactory.getLogger(ResourceEventPublisher.class);

    private final RabbitTemplate rabbit;

    public ResourceEventPublisher(RabbitTemplate rabbit) {
        this.rabbit = rabbit;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void surReservation(ReservationChangee e) {
        String cle = e.statut() == StatutReservation.ACTIVE ? "ressource.reservee" : "ressource.liberee";
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("reservationId", e.reservationId().toString());
        payload.put("ambulanceId", e.ambulanceId().toString());
        payload.put("missionId", e.missionId() == null ? null : e.missionId().toString());
        payload.put("incidentId", e.incidentId());
        try {
            rabbit.convertAndSend(cle, RescueOpsEvent.of(cle, payload));
        } catch (AmqpException ex) {
            // Le commit a déjà eu lieu : une panne de RabbitMQ ne transforme pas une réservation réussie en erreur.
            log.error("Événement {} non publié (RabbitMQ indisponible) : {}", cle, payload, ex);
        }
    }
}
