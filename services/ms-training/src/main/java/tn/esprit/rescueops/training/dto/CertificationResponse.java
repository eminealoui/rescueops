package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.time.LocalDate;
import java.util.UUID;

/** {@code numero} : référence lisible affichée aux utilisateurs et imprimée sur le certificat. */
public record CertificationResponse(UUID id, UUID evaluationId, UUID formationId, UUID titulaireUserId,
                                    Instant dateDelivrance, LocalDate valideJusquAu, boolean valide,
                                    String titulaireDisplayName, Instant revoqueeLe, String motifRevocation,
                                    String numero, String formationTitre) {
    public CertificationResponse(UUID id, UUID evaluationId, UUID formationId, UUID titulaireUserId,
                                 Instant dateDelivrance, LocalDate valideJusquAu, boolean valide) {
        this(id, evaluationId, formationId, titulaireUserId, dateDelivrance, valideJusquAu, valide,
                null, null, null, null, null);
    }
}
