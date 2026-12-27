package tn.esprit.rescueops.training.service;

import tn.esprit.rescueops.common.error.BusinessRuleException;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** Score normalisé sur 100; les décimales sont arrondies à deux chiffres avec HALF_UP. */
public final class CalculateurScoreSimulation {

    private CalculateurScoreSimulation() {
    }

    public static BigDecimal calculer(long pointsObtenus, long pointsMaximum) {
        if (pointsMaximum <= 0 || pointsObtenus < 0 || pointsObtenus > pointsMaximum) {
            throw new BusinessRuleException("SCORE_INVALIDE", "Le total des points ne permet pas de calculer un score valide.");
        }
        return BigDecimal.valueOf(pointsObtenus).multiply(BigDecimal.valueOf(100))
                .divide(BigDecimal.valueOf(pointsMaximum), 2, RoundingMode.HALF_UP);
    }
}
