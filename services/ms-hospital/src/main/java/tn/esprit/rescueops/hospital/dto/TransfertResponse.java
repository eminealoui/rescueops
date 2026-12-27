package tn.esprit.rescueops.hospital.dto;

import tn.esprit.rescueops.hospital.domain.Gravite;
import tn.esprit.rescueops.hospital.domain.Specialite;
import tn.esprit.rescueops.hospital.domain.StatutTransfert;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

/**
 * Demande de transfert. {@code historique} et {@code demandeurNom} ne sont remplis que sur le détail
 * (GET /api/transfers/{id}) ; {@code demandeurNom} vient de ms-user (OpenFeign) et vaut null s'il est indisponible.
 */
public record TransfertResponse(UUID id, UUID missionId, Specialite specialiteRequise, Gravite gravite,
                                Double latitudeOrigine, Double longitudeOrigine, UUID serviceId, String hopitalNom,
                                StatutTransfert statut, Instant expireAt, String demandeurUserId, String demandeurNom,
                                String traiteParUserId, String motifRefus, Instant createdAt,
                                List<Etape> historique) {

    /** Copie avec le nom affichable du demandeur (fourni par ms-user). */
    public TransfertResponse avecDemandeurNom(String nom) {
        return new TransfertResponse(id, missionId, specialiteRequise, gravite, latitudeOrigine, longitudeOrigine,
                serviceId, hopitalNom, statut, expireAt, demandeurUserId, nom, traiteParUserId, motifRefus,
                createdAt, historique);
    }

    public record Etape(StatutTransfert ancienStatut, StatutTransfert nouveauStatut, String acteurUserId,
                        Instant horodatage, String commentaire) {
    }
}
