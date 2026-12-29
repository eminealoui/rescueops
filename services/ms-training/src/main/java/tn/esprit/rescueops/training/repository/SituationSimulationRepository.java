package tn.esprit.rescueops.training.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import tn.esprit.rescueops.training.domain.SituationSimulation;

import java.util.List;
import java.util.UUID;

public interface SituationSimulationRepository extends JpaRepository<SituationSimulation, UUID> {

    List<SituationSimulation> findByScenario_IdOrderByOrdreAsc(UUID scenarioRevisionId);
}
