package tn.esprit.rescueops.training.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.training.domain.SessionFormation;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface SessionFormationRepository extends JpaRepository<SessionFormation, UUID> {

    List<SessionFormation> findByFormation_IdOrderByDateDebutAsc(UUID formationId);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select s from SessionFormation s where s.id = :id")
    Optional<SessionFormation> findByIdForUpdate(@Param("id") UUID id);
}
