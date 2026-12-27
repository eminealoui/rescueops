package tn.esprit.rescueops.resource.dto;

import tn.esprit.rescueops.resource.domain.*;

import java.util.List;
import java.util.UUID;

/** deGarde : l'équipe est dans un de ses créneaux en ce moment. */
public record EquipeResponse(UUID id, String nom, String chefUserId, StatutEquipe statut, List<Competence> competences,
                             List<MembreEquipe> membres, boolean deGarde, UUID ambulanceId,
                             String ambulanceImmatriculation) {

    public static EquipeResponse de(EquipeSecours e, Ambulance ambulance, boolean deGarde) {
        return new EquipeResponse(e.getId(), e.getNom(), e.getChefUserId(), e.getStatut(),
                e.getCompetences().stream().sorted().toList(), List.copyOf(e.getMembres()), deGarde,
                ambulance == null ? null : ambulance.getId(), ambulance == null ? null : ambulance.getImmatriculation());
    }
}
