package tn.esprit.rescueops.resource.event;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;
import tn.esprit.rescueops.common.event.RescueOpsEvent;
import tn.esprit.rescueops.resource.service.ReservationService;

import java.util.Map;
import java.util.UUID;

/** Fin de mission (publiée par ms-intervention) : l'ambulance et son équipe redeviennent disponibles. */
@Component
public class MissionTermineeListener {

    private static final Logger log = LoggerFactory.getLogger(MissionTermineeListener.class);

    private final ReservationService reservations;

    public MissionTermineeListener(ReservationService reservations) {
        this.reservations = reservations;
    }

    @RabbitListener(queues = MessagingConfig.FILE_MISSION_TERMINEE)
    public void recevoir(RescueOpsEvent<Map<String, Object>> event) {
        if (event.eventId() == null) {
            log.warn("mission.terminee sans eventId ignoré : {}", event);
            return;
        }
        reservations.terminerMission(event.eventId(), event.occurredAt(), lireId(event, "missionId"),
                lireId(event, "ambulanceId"));
    }

    /** Identifiant absent ou illisible : null. Rejouer le message trois fois n'y changerait rien. */
    private static UUID lireId(RescueOpsEvent<Map<String, Object>> event, String champ) {
        Object brut = event.payload() == null ? null : event.payload().get(champ);
        if (brut == null) {
            return null;
        }
        try {
            return UUID.fromString(brut.toString());
        } catch (IllegalArgumentException e) {
            log.warn("mission.terminee {} : {} invalide « {} »", event.eventId(), champ, brut);
            return null;
        }
    }
}
