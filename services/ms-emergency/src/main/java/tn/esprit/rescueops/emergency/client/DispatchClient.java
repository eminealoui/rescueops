package tn.esprit.rescueops.emergency.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.time.Instant;
import java.util.List;

/** Appels OpenFeign vers ms-dispatch (nom Eureka). Le jeton de l'utilisateur est transmis par rescueops-common. */
@FeignClient(name = "ms-dispatch", path = "/api/dispatch")
public interface DispatchClient {

    @GetMapping("/affectations/incident/{incidentId}")
    List<Affectation> parIncident(@PathVariable("incidentId") String incidentId);

    record Affectation(Long id, String ressourceId, String typeRessource, String statut, Double score,
                       Instant createdAt, Instant updatedAt) {
    }
}
