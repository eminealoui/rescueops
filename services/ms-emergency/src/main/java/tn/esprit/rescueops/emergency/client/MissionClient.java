package tn.esprit.rescueops.emergency.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Appels OpenFeign vers ms-intervention (nom Eureka). Le jeton de l'utilisateur est transmis par rescueops-common. */
@FeignClient(name = "ms-intervention", path = "/api/interventions/missions")
public interface MissionClient {

    @GetMapping("/incident/{incidentId}")
    List<Mission> parIncident(@PathVariable("incidentId") String incidentId);

    record Mission(UUID id, String statut, Instant creeLe, UUID incidentId, UUID ambulanceId,
                   String ambulancierKeycloakId) {
    }
}
