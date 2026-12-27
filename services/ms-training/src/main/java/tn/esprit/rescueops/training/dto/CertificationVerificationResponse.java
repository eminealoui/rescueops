package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** Informations strictement nécessaires à la vérification d'un certificat. */
public record CertificationVerificationResponse(UUID certificationId, String titulaire,
                                                String formation, Instant dateDelivrance,
                                                LocalDate valideJusquAu, boolean valide) {
}
