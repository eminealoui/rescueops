package tn.esprit.rescueops.training.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.training.domain.ActionCertification;
import tn.esprit.rescueops.training.domain.CertificationEventOutbox;

import java.util.List;
import java.util.UUID;

public interface CertificationEventOutboxRepository extends JpaRepository<CertificationEventOutbox, UUID> {

    boolean existsByCertification_IdAndAction(UUID certificationId, ActionCertification action);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from CertificationEventOutbox o where o.publieLe is null order by o.creeLe asc")
    List<CertificationEventOutbox> findPendingForUpdate(Pageable pageable);

    @Modifying
    @Query(value = """
            INSERT IGNORE INTO certification_event_outbox
                (id, certification_id, action, correlation_id, cree_le, publie_le)
            SELECT UUID_TO_BIN(UUID()), c.id, 'EXPIREE', NULL, UTC_TIMESTAMP(6), NULL
            FROM certification c
            WHERE c.valide_jusqu_au < :date
              AND NOT EXISTS (
                  SELECT 1 FROM certification_event_outbox o
                  WHERE o.certification_id = c.id AND o.action = 'EXPIREE'
              )
            """, nativeQuery = true)
    int insererEvenementsExpirationManquants(@Param("date") java.sql.Date date);
}
