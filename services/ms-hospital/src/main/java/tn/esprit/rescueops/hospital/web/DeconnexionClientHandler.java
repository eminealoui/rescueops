package tn.esprit.rescueops.hospital.web;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.async.AsyncRequestNotUsableException;

/**
 * Navigateur parti pendant le flux « EN DIRECT » (page fermée ou rechargée) : c'est un cas normal, pas une erreur.
 * Sans ce gestionnaire, le gestionnaire commun de rescueops-common journalisait une ERROR « Erreur inattendue »
 * (Broken pipe) et tentait d'écrire une réponse JSON dans un flux déjà coupé.
 * Placé avant le gestionnaire commun ; il ne s'applique qu'à ms-hospital.
 */
@RestControllerAdvice
@Order(Ordered.HIGHEST_PRECEDENCE)
class DeconnexionClientHandler {

    private static final Logger log = LoggerFactory.getLogger(DeconnexionClientHandler.class);

    @ExceptionHandler(AsyncRequestNotUsableException.class)
    void navigateurParti(AsyncRequestNotUsableException e) {
        // Rien à renvoyer : le navigateur n'écoute plus. Il se reconnectera s'il revient.
        log.debug("Client déconnecté du flux : {}", e.getMessage());
    }
}
