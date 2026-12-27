package tn.esprit.rescueops.resource.domain;

/** Compétences d'une équipe, exigées selon le type d'ambulance. */
public enum Competence implements Libelle {
    PREMIERS_SECOURS("premiers secours"), REANIMATION("réanimation"), TRAUMATOLOGIE("traumatologie"),
    PEDIATRIE("pédiatrie"), OBSTETRIQUE("obstétrique");

    private final String libelle;

    Competence(String libelle) {
        this.libelle = libelle;
    }

    @Override
    public String libelle() {
        return libelle;
    }
}
