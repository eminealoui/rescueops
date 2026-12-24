package tn.esprit.rescueops.resource.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;

/** Membre d'une équipe : il n'existe pas en dehors d'elle. */
@Embeddable
public record MembreEquipe(
        @Column(nullable = false, length = 100) String nom,
        @Enumerated(EnumType.STRING) @Column(nullable = false, length = 30) FonctionMembre fonction) {
}
