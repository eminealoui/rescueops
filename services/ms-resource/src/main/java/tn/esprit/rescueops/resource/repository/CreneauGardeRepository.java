package tn.esprit.rescueops.resource.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.resource.domain.CreneauGarde;

import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;

public interface CreneauGardeRepository extends JpaRepository<CreneauGarde, UUID> {

    List<CreneauGarde> findByEquipeIdAndFinAfterOrderByDebutAsc(UUID equipeId, Instant apres);

    @Query("SELECT COUNT(c) > 0 FROM CreneauGarde c WHERE c.equipe.id = :equipeId AND c.debut < :fin AND c.fin > :debut")
    boolean chevauche(@Param("equipeId") UUID equipeId, @Param("debut") Instant debut, @Param("fin") Instant fin);

    /** Équipes de garde à un instant donné. */
    @Query("SELECT DISTINCT c.equipe.id FROM CreneauGarde c WHERE c.debut <= :instant AND c.fin > :instant")
    Set<UUID> equipesDeGarde(@Param("instant") Instant instant);
}
