package tn.esprit.rescueops.training.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import tn.esprit.rescueops.training.domain.InscriptionSession;

import java.util.UUID;

public interface InscriptionSessionRepository extends JpaRepository<InscriptionSession, UUID> {

    boolean existsBySession_IdAndApprenantUserId(UUID sessionId, String apprenantUserId);

    boolean existsBySession_Formation_IdAndApprenantUserId(UUID formationId, String apprenantUserId);

    long countBySession_Id(UUID sessionId);

    @EntityGraph(attributePaths = {"session", "session.formation"})
    Page<InscriptionSession> findByApprenantUserIdOrderByInscritLeDescIdDesc(String apprenantUserId,
                                                                             Pageable pageable);
}
