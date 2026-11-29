package tn.esprit.rescueops.hospital.client;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

import java.util.Optional;

/**
 * Noms des utilisateurs, lus dans ms-user par OpenFeign (ms-hospital n'a pas accès à la base user_db).
 * Si ms-user ne répond pas ou ne connaît pas l'utilisateur, on renvoie « vide » : l'écran affiche alors
 * le détail du transfert sans le nom, au lieu d'échouer entièrement.
 */
@Component
public class AnnuaireUtilisateurs {

    private static final Logger log = LoggerFactory.getLogger(AnnuaireUtilisateurs.class);

    private final UserClient users;

    public AnnuaireUtilisateurs(UserClient users) {
        this.users = users;
    }

    public Optional<String> nomAffichable(String keycloakId) {
        if (keycloakId == null) {
            return Optional.empty();
        }
        try {
            return Optional.ofNullable(users.summary(keycloakId)).map(UserClient.UserSummary::displayName);
        } catch (RuntimeException e) {
            // 404 (profil jamais créé), ms-user arrêté, délai dépassé : le transfert reste lisible.
            log.warn("Nom de l'utilisateur {} indisponible depuis ms-user : {}", keycloakId, e.getMessage());
            return Optional.empty();
        }
    }
}
