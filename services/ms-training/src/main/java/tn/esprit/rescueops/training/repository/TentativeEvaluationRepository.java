package tn.esprit.rescueops.training.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import tn.esprit.rescueops.training.domain.TentativeEvaluation;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface TentativeEvaluationRepository extends JpaRepository<TentativeEvaluation, UUID> {

    long countByEvaluation_Id(UUID evaluationId);

    long countByEvaluation_IdAndApprenantUserId(UUID evaluationId, String apprenantUserId);

    boolean existsByEvaluation_IdAndApprenantUserIdAndReussieTrue(UUID evaluationId, String apprenantUserId);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    Page<TentativeEvaluation> findByApprenantUserIdOrderBySoumiseLeDescIdDesc(String apprenantUserId,
                                                                               Pageable pageable);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    Page<TentativeEvaluation> findByEvaluation_IdOrderBySoumiseLeDescIdDesc(UUID evaluationId,
                                                                            Pageable pageable);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    List<TentativeEvaluation> findByEvaluation_Formation_IdAndApprenantUserIdInOrderBySoumiseLeDesc(
            UUID formationId, Collection<String> apprenantUserIds);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    List<TentativeEvaluation> findByEvaluation_Formation_IdAndApprenantUserIdOrderBySoumiseLeDesc(
            UUID formationId, String apprenantUserId);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    List<TentativeEvaluation> findByEvaluation_Formation_IdInAndApprenantUserIdOrderBySoumiseLeDesc(
            Collection<UUID> formationIds, String apprenantUserId);
}
