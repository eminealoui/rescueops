package tn.esprit.rescueops.training.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import tn.esprit.rescueops.training.domain.ReponseSimulation;

import java.util.List;
import java.util.UUID;

public interface ReponseSimulationRepository extends JpaRepository<ReponseSimulation, UUID> {

    List<ReponseSimulation> findByExecution_IdOrderByOrdreAsc(UUID executionId);
}
