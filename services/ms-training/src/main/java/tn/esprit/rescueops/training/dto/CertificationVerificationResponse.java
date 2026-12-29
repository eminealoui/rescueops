package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Informations strictement nécessaires à la vérification d'un certificat; le motif de révocation reste interne. */
public record CertificationVerificationResponse(UUID certificationId, String titulaire,
                                                String formation, Instant dateDelivrance,
                                                LocalDate valideJusquAu, boolean valide, boolean revoquee,
                                                String numero) {
    public CertificationVerificationResponse(UUID certificationId, String titulaire, String formation,
                                             Instant dateDelivrance, LocalDate valideJusquAu, boolean valide) {
        this(certificationId, titulaire, formation, dateDelivrance, valideJusquAu, valide, false, null);
    }
}
