package tn.esprit.rescueops.resource.domain;

/** Statut d'une ambulance. Il ne change que par une réservation, une libération ou une maintenance. */
public enum Disponibilite {
    DISPONIBLE, RESERVEE, EN_MISSION, EN_MAINTENANCE;

    /** Vrai si l'ambulance est affectée à une intervention : son équipage et son matériel sont alors figés. */
    public boolean engagee() {
        return this == RESERVEE || this == EN_MISSION;
    }
}
