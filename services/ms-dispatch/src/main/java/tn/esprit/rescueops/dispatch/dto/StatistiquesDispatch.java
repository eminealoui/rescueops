package tn.esprit.rescueops.dispatch.dto;

/** Indicateurs du back-office. {@code scoreMoyen} est entre 0 et 1, null s'il n'y a aucun score. */
public record StatistiquesDispatch(
        long affectations,
        long proposees,
        long confirmees,
        long annulees,
        long recommandations,
        Double scoreMoyen
) {}
