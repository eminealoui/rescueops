package tn.esprit.rescueops.training.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.training.domain.InscriptionSession;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface InscriptionSessionRepository extends JpaRepository<InscriptionSession, UUID> {

    boolean existsBySession_IdAndApprenantUserId(UUID sessionId, String apprenantUserId);

    boolean existsBySession_Formation_IdAndSession_AnnuleeLeIsNullAndApprenantUserId(UUID formationId, String apprenantUserId);

    long countBySession_Id(UUID sessionId);

    long deleteBySession_IdAndApprenantUserId(UUID sessionId, String apprenantUserId);

    @EntityGraph(attributePaths = {"session", "session.formation"})
    Page<InscriptionSession> findByApprenantUserIdOrderByInscritLeDescIdDesc(String apprenantUserId,
                                                                             Pageable pageable);

    @Query(value = "select distinct i.apprenantUserId from InscriptionSession i "
            + "where i.session.formation.id = :formationId order by i.apprenantUserId",
            countQuery = "select count(distinct i.apprenantUserId) from InscriptionSession i "
                    + "where i.session.formation.id = :formationId")
    Page<String> findDistinctApprenantsParFormation(@Param("formationId") UUID formationId, Pageable pageable);

    @EntityGraph(attributePaths = {"session", "session.formation"})
    List<InscriptionSession> findBySession_Formation_IdAndApprenantUserIdIn(UUID formationId,
                                                                             Collection<String> apprenantUserIds);

    @EntityGraph(attributePaths = {"session", "session.formation"})
    List<InscriptionSession> findBySession_Formation_IdAndApprenantUserId(UUID formationId,
                                                                           String apprenantUserId);

    @EntityGraph(attributePaths = {"session", "session.formation"})
    List<InscriptionSession> findBySession_Formation_IdInAndApprenantUserId(Collection<UUID> formationIds,
                                                                             String apprenantUserId);
}
