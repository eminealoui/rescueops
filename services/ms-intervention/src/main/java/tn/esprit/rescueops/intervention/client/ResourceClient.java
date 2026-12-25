package tn.esprit.rescueops.intervention.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

import java.util.UUID;

/** Appels OpenFeign vers ms-resource (nom Eureka). Le jeton de l'utilisateur est transmis par rescueops-common. */
@FeignClient(name = "ms-resource", path = "/api/resources")
public interface ResourceClient {

    @GetMapping("/ambulances/{id}")
    Ambulance ambulance(@PathVariable("id") String id);

    record Ambulance(UUID id, String immatriculation, String type, String statut, String position, Double latitude,
                     Double longitude, String equipeNom) {
    }
}
