package tn.esprit.rescueops.resource.web;

/** Expressions @PreAuthorize du module. */
final class Droits {

    /** Administrer le parc. */
    static final String GESTION = "hasAnyRole('GESTIONNAIRE_RESSOURCES', 'ADMIN')";
    /** Consulter le parc et les disponibilités. */
    static final String LECTURE = "hasAnyRole('GESTIONNAIRE_RESSOURCES', 'OPERATEUR', 'AMBULANCIER', 'ADMIN')";
    /** Réserver et libérer (l'opérateur passe par ms-dispatch, qui transmet son token). */
    static final String RESERVATION = "hasAnyRole('GESTIONNAIRE_RESSOURCES', 'OPERATEUR', 'ADMIN')";

    private Droits() {
    }
}
