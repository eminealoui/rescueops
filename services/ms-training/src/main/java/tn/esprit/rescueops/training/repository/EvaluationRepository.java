package tn.esprit.rescueops.training.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.training.domain.Evaluation;

import java.util.List;
import java.util.Collection;
import java.util.Optional;
import java.util.UUID;

public interface EvaluationRepository extends JpaRepository<Evaluation, UUID> {

    List<Evaluation> findByFormation_IdOrderByCreeLeAsc(UUID formationId);

    List<Evaluation> findByFormation_IdInOrderByCreeLeAsc(Collection<UUID> formationIds);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from Evaluation e where e.id = :id")
    Optional<Evaluation> findByIdForUpdate(@Param("id") UUID id);
}
