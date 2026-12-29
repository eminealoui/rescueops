package tn.esprit.rescueops.training.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import tn.esprit.rescueops.training.domain.ActionSimulation;

import java.util.List;
import java.util.UUID;

public interface ActionSimulationRepository extends JpaRepository<ActionSimulation, UUID> {

    List<ActionSimulation> findBySituation_IdOrderByOrdreAsc(UUID situationId);
}
