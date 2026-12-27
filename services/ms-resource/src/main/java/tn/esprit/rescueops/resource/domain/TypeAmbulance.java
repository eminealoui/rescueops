package tn.esprit.rescueops.resource.domain;

import java.util.Set;

/** Type d'ambulance, avec le matériel et les compétences sans lesquels elle ne peut pas partir. */
public enum TypeAmbulance {

    TRANSPORT(Set.of(), Set.of()),
    SECOURS(Set.of(TypeEquipement.DEFIBRILLATEUR), Set.of(Competence.PREMIERS_SECOURS)),
    REANIMATION(Set.of(TypeEquipement.DEFIBRILLATEUR, TypeEquipement.RESPIRATEUR), Set.of(Competence.REANIMATION));

    private final Set<TypeEquipement> equipementsRequis;
    private final Set<Competence> competencesRequises;

    TypeAmbulance(Set<TypeEquipement> equipementsRequis, Set<Competence> competencesRequises) {
        this.equipementsRequis = equipementsRequis;
        this.competencesRequises = competencesRequises;
    }

    public Set<TypeEquipement> equipementsRequis() {
        return equipementsRequis;
    }

    public Set<Competence> competencesRequises() {
        return competencesRequises;
    }
}
