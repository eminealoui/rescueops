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
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface CertificationRepository extends JpaRepository<Certification, UUID> {

    @Override
    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    Optional<Certification> findById(UUID id);

    boolean existsByEvaluation_IdAndTitulaireUserIdAndValideJusquAuGreaterThanEqual(
            UUID evaluationId, String titulaireUserId, LocalDate date);

    List<Certification> findByTitulaireUserIdAndValideJusquAuGreaterThanEqualOrderByValideJusquAuAsc(
            String titulaireUserId, LocalDate date);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    Page<Certification> findByTitulaireUserIdOrderByDateDelivranceDescIdDesc(String titulaireUserId,
                                                                              Pageable pageable);

    @EntityGraph(attributePaths = {"evaluation", "evaluation.formation"})
    Page<Certification> findByEvaluation_Formation_IdOrderByDateDelivranceDescIdDesc(UUID formationId,
                                                                                     Pageable pageable);

    @Query("select c.id from Certification c where c.valideJusquAu < :date")
    List<UUID> findExpiredIds(@Param("date") LocalDate date);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select c from Certification c where c.id = :id")
    Optional<Certification> findByIdForUpdate(@Param("id") UUID id);
}
