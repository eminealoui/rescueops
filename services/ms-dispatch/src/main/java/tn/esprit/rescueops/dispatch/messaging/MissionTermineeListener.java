package tn.esprit.rescueops.dispatch.messaging;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.amqp.rabbit.annotation.RabbitListener;
import org.springframework.stereotype.Component;
import tn.esprit.rescueops.common.event.RescueOpsEvent;
import tn.esprit.rescueops.dispatch.service.AffectationService;

import java.util.Map;

/**
 * Consommateur de {@code mission.terminee}, publié par ms-intervention quand l'ambulancier termine la mission.
 * <p>
 * L'affectation confirmée de l'ambulance passe à TERMINEE : l'ambulance peut de nouveau être proposée et affectée.
 * Payload : {@code missionId}, et {@code ambulanceId} (absent pour une mission créée à la main : rien à faire).
 */
@Component
public class MissionTermineeListener {

    private static final Logger log = LoggerFactory.getLogger(MissionTermineeListener.class);

    private final AffectationService affectationService;

    public MissionTermineeListener(AffectationService affectationService) {
        this.affectationService = affectationService;
    }

    @RabbitListener(queues = MessagingConfig.QUEUE_MISSION_TERMINEE)
    public void onMissionTerminee(RescueOpsEvent<Map<String, Object>> event) {
        Object ambulanceId = event.payload() == null ? null : event.payload().get("ambulanceId");
        if (ambulanceId == null || ambulanceId.toString().isBlank()) {
            log.info("[dispatch] mission.terminee {} sans ambulanceId : aucune affectation à terminer", event.eventId());
            return;
        }
        affectationService.terminerPourRessource(ambulanceId.toString());
    }
}
