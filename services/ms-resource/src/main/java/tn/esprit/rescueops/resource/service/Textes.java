package tn.esprit.rescueops.resource.service;

final class Textes {

    private Textes() {
    }

    /** Texte sans espaces superflus, ou null s'il est vide. */
    static String nettoyer(String texte) {
        return texte == null || texte.isBlank() ? null : texte.trim();
    }
}
