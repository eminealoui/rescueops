package tn.esprit.rescueops.intervention.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.UUID;

/** Appels OpenFeign vers ms-emergency (nom Eureka). Le jeton de l'utilisateur est transmis par rescueops-common. */
@FeignClient(name = "ms-emergency", path = "/api/emergencies")
public interface IncidentClient {

    @GetMapping("/{id}")
    Incident trouver(@PathVariable("id") String id);

    /** Seuls les champs utiles ici : les autres sont ignorés à la lecture. */
    record Incident(UUID id, String titre, String type, String adresse, Double latitude, Double longitude,
                    Integer nombreVictimes, String statut, String gravite, String priorite) {
    }
}
