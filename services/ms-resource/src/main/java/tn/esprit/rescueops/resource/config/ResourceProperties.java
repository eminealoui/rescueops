package tn.esprit.rescueops.resource.config;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

import java.time.Duration;

/**
 * Réglages métier du module (application.yml, préfixe rescueops.resource).
 *
 * @param margeMaintenance une ambulance dont la maintenance commence dans ce délai n'est plus proposée
 */
@ConfigurationProperties("rescueops.resource")
public record ResourceProperties(@DefaultValue("2h") Duration margeMaintenance) {
}
