package tn.esprit.rescueops.training.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.training.domain.ScenarioSimulation;
import tn.esprit.rescueops.training.domain.StatutScenarioSimulation;

import java.util.List;
import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

public interface ScenarioSimulationRepository extends JpaRepository<ScenarioSimulation, UUID> {

    List<ScenarioSimulation> findByScenarioKeyOrderByRevisionDesc(UUID scenarioKey);

    List<ScenarioSimulation> findByFormation_IdOrderByScenarioKeyAscRevisionDesc(UUID formationId);

    List<ScenarioSimulation> findByFormation_IdAndStatutOrderByTitreAsc(UUID formationId,
                                                                         StatutScenarioSimulation statut);

    List<ScenarioSimulation> findByFormation_IdInAndStatutOrderByTitreAsc(Collection<UUID> formationIds,
                                                                           StatutScenarioSimulation statut);

    @Query("select s.formation.id from ScenarioSimulation s where s.scenarioKey = :key order by s.revision desc")
    List<UUID> findFormationIdsByScenarioKeyOrderByRevisionDesc(@Param("key") UUID scenarioKey);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from ScenarioSimulation s where s.scenarioKey = :key order by s.revision desc")
    List<ScenarioSimulation> findByScenarioKeyForUpdate(@Param("key") UUID scenarioKey);

    Optional<ScenarioSimulation> findByScenarioKeyAndStatut(UUID scenarioKey, StatutScenarioSimulation statut);

}
