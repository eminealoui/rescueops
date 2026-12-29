package tn.esprit.rescueops.training.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import tn.esprit.rescueops.training.domain.ActionCertification;
import tn.esprit.rescueops.training.domain.CertificationEventOutbox;

import java.util.List;
import java.util.UUID;

public interface CertificationEventOutboxRepository extends JpaRepository<CertificationEventOutbox, UUID> {

    boolean existsByCertification_IdAndAction(UUID certificationId, ActionCertification action);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select o from CertificationEventOutbox o where o.publieLe is null order by o.creeLe asc")
    List<CertificationEventOutbox> findPendingForUpdate(Pageable pageable);
}
