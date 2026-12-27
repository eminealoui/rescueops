package tn.esprit.rescueops.resource.dto;

/** Raison pour laquelle une ambulance ne peut pas être envoyée : code stable et texte pour l'utilisateur. */
public record MotifIndisponibilite(Code code, String message) {

    public enum Code {
        STATUT, SANS_EQUIPE, EQUIPE_INDISPONIBLE, HORS_PLANNING, COMPETENCE_MANQUANTE, EQUIPEMENT_MANQUANT, MAINTENANCE
    }
}
