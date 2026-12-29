package tn.esprit.rescueops.training.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.training.domain.Certification;

import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CertificationRepository extends JpaRepository<Certification, UUID> {

    @Override
    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    Optional<Certification> findById(UUID id);

    boolean existsByEvaluation_IdAndTitulaireUserIdAndRevoqueeLeIsNullAndValideJusquAuGreaterThanEqual(
            UUID evaluationId, String titulaireUserId, LocalDate date);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    List<Certification> findByTitulaireUserIdAndRevoqueeLeIsNullAndValideJusquAuGreaterThanEqualOrderByValideJusquAuAsc(
            String titulaireUserId, LocalDate date);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    Page<Certification> findByTitulaireUserIdOrderByDateDelivranceDescIdDesc(String titulaireUserId,
                                                                              Pageable pageable);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    Page<Certification> findByEvaluation_Formation_IdOrderByDateDelivranceDescIdDesc(UUID formationId,
                                                                                     Pageable pageable);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    List<Certification> findByEvaluation_Formation_IdAndTitulaireUserIdInOrderByDateDelivranceDesc(
            UUID formationId, Collection<String> titulaireUserIds);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    List<Certification> findByEvaluation_Formation_IdAndTitulaireUserIdOrderByDateDelivranceDesc(
            UUID formationId, String titulaireUserId);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    List<Certification> findByEvaluation_Formation_IdInAndTitulaireUserIdOrderByDateDelivranceDesc(
            Collection<UUID> formationIds, String titulaireUserId);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    Optional<Certification> findByNumeroSequence(Long numeroSequence);

    /** Prérequis : une certification valide de n'importe quel QCM de la formation suffit. */
    boolean existsByEvaluation_Formation_IdAndTitulaireUserIdAndRevoqueeLeIsNullAndValideJusquAuGreaterThanEqual(
            UUID formationId, String titulaireUserId, LocalDate date);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Certification c where c.id = :id")
    Optional<Certification> findByIdForUpdate(@Param("id") UUID id);
}
