package tn.esprit.rescueops.intervention.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;


/** Appels OpenFeign vers ms-user (nom Eureka). Le jeton de l'utilisateur est transmis par rescueops-common. */
@FeignClient(name = "ms-user", path = "/api/users")
public interface UserClient {

    /** Nom affichable, à partir de l'identifiant Keycloak (sub). */
    @GetMapping("/{keycloakId}/summary")
    Utilisateur resume(@PathVariable("keycloakId") String keycloakId);

    record Utilisateur(String keycloakId, String displayName, String organisation) {
    }
}
