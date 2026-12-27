package tn.esprit.rescueops.intervention.client;

import feign.FeignException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.function.Supplier;

/**
 * Lecture facultative dans un autre service : s'il est arrêté, lent, ou refuse l'accès, on renvoie null et on note
 * la raison. La page reste lisible avec les données des autres services au lieu d'échouer entièrement.
 */
public final class LectureDistante {

    private static final Logger log = LoggerFactory.getLogger(LectureDistante.class);

    private LectureDistante() {
    }

    public static <T> T lire(String service, List<String> indisponibles, Supplier<T> appel) {
        try {
            return appel.get();
        } catch (FeignException e) {
            String raison = switch (e.status()) {
                case 401, 403 -> "accès refusé pour votre rôle";
                case 404 -> "donnée introuvable";
                default -> "service injoignable";
            };
            log.warn("Lecture dans {} impossible ({}) : {}", service, raison, e.getMessage());
            indisponibles.add(service + " : " + raison);
            return null;
        }
    }
}
