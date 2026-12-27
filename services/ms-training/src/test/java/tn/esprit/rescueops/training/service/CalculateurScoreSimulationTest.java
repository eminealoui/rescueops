package tn.esprit.rescueops.training.service;

import org.junit.jupiter.api.Test;
import tn.esprit.rescueops.common.error.BusinessRuleException;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

class CalculateurScoreSimulationTest {

    @Test
    void calculeLesBornesEtArronditAvecHalfUp() {
        assertThat(CalculateurScoreSimulation.calculer(0, 3)).isEqualByComparingTo("0.00");
        assertThat(CalculateurScoreSimulation.calculer(2, 3)).isEqualByComparingTo("66.67");
        assertThat(CalculateurScoreSimulation.calculer(1, 6)).isEqualByComparingTo("16.67");
        assertThat(CalculateurScoreSimulation.calculer(3, 3)).isEqualByComparingTo("100.00");
    }

    @Test
    void refuseUnDenominateurVideOuUnTotalIncoherent() {
        assertThatThrownBy(() -> CalculateurScoreSimulation.calculer(0, 0))
                .isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> CalculateurScoreSimulation.calculer(4, 3))
                .isInstanceOf(BusinessRuleException.class);
    }
}
