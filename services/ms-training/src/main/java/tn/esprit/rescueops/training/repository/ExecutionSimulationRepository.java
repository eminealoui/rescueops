package tn.esprit.rescueops.training.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.training.domain.ExecutionSimulation;

import java.util.Optional;
import java.util.UUID;

public interface ExecutionSimulationRepository extends JpaRepository<ExecutionSimulation, UUID> {

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from ExecutionSimulation e where e.id = :id")
    Optional<ExecutionSimulation> findByIdForUpdate(@Param("id") UUID id);

    Page<ExecutionSimulation> findByApprenantUserIdOrderByCommenceeLeDescIdDesc(String apprenantUserId,
                                                                                  Pageable pageable);

    Page<ExecutionSimulation> findByScenario_Formation_IdOrderByCommenceeLeDescIdDesc(UUID formationId,
                                                                                       Pageable pageable);
}
