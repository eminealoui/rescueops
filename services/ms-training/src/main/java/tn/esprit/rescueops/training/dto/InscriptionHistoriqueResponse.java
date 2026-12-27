package tn.esprit.rescueops.training.dto;

import java.time.Instant;
import java.util.UUID;

/** Inscription personnelle; l'identité du titulaire n'est pas répétée dans la réponse. */
public record InscriptionHistoriqueResponse(UUID inscriptionId, UUID sessionId, UUID formationId,
                                             String formationTitre, String prerequis,
                                             Instant dateDebut, int capacite, Instant inscritLe) {
}
