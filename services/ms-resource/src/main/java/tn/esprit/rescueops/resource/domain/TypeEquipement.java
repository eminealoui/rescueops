package tn.esprit.rescueops.resource.domain;

/** Catégories de matériel embarqué. */
public enum TypeEquipement implements Libelle {
    DEFIBRILLATEUR("défibrillateur"), RESPIRATEUR("respirateur"), OXYGENE("oxygène"), BRANCARD("brancard"),
    MONITEUR("moniteur"), TROUSSE_SECOURS("trousse de secours"), AUTRE("autre");

    private final String libelle;

    TypeEquipement(String libelle) {
        this.libelle = libelle;
    }

    @Override
    public String libelle() {
        return libelle;
    }
}
