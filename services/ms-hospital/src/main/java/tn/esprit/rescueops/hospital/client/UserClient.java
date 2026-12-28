package tn.esprit.rescueops.hospital.client;

import org.springframework.cloud.openfeign.FeignClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;

/**
 * Client OpenFeign vers ms-user. {@code name = "ms-user"} est un NOM Eureka, pas une adresse :
 * l'instance est trouvée dans l'annuaire à chaque appel, et répartie s'il y en a plusieurs (Spring Cloud LoadBalancer).
 * Le jeton de l'utilisateur et le X-Correlation-Id sont ajoutés automatiquement (intercepteur de rescueops-common).
 */
@FeignClient(name = "ms-user")
public interface UserClient {

    /** Nom affichable d'un utilisateur, à partir de son identifiant Keycloak (sub). */
    @GetMapping("/api/users/{keycloakId}/summary")
    UserSummary summary(@PathVariable("keycloakId") String keycloakId);

    record UserSummary(String keycloakId, String displayName, String organisation) {
    }
}
