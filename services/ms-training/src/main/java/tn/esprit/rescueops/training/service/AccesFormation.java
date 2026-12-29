package tn.esprit.rescueops.training.service;

import org.springframework.security.access.AccessDeniedException;
import tn.esprit.rescueops.common.error.BusinessRuleException;
import tn.esprit.rescueops.common.error.NotFoundException;
import tn.esprit.rescueops.common.security.CurrentUser;
import tn.esprit.rescueops.common.security.Role;
import tn.esprit.rescueops.training.domain.Formation;
import tn.esprit.rescueops.training.domain.StatutFormation;

import java.util.Objects;

/** Centralise la propriété d'une formation et la visibilité de ses brouillons. */
final class AccesFormation {

    private AccesFormation() {
    }

    static CurrentUser utilisateurCourant() {
        return CurrentUser.current()
                .orElseThrow(() -> new AccessDeniedException("Authentification requise"));
    }

    static boolean adminOuProprietaire(Formation formation, CurrentUser user) {
        return user.has(Role.ADMIN)
                || (user.has(Role.FORMATEUR) && Objects.equals(formation.getCreePar(), user.keycloakId()));
    }

    static void exigerProprietaireOuAdmin(Formation formation) {
        if (!adminOuProprietaire(formation, utilisateurCourant())) {
            throw new AccessDeniedException("Le formateur ne possède pas cette formation.");
        }
    }

    static void masquerBrouillon(Formation formation) {
        if (formation.getStatut() == StatutFormation.PUBLIEE) {
            return;
        }
        if (!adminOuProprietaire(formation, utilisateurCourant())) {
            throw new NotFoundException("Formation introuvable");
        }
    }

    static void exigerFormationPublieePourApprenant(Formation formation) {
        CurrentUser user = utilisateurCourant();
        // ADMIN conserve son contrat existant, même si le compte a aussi APPRENANT.
        if (!user.has(Role.ADMIN) && formation.getStatut() != StatutFormation.PUBLIEE) {
            throw new BusinessRuleException("FORMATION_NON_PUBLIEE",
                    "Cette action est disponible uniquement pour une formation publiée.");
        }
    }
}
