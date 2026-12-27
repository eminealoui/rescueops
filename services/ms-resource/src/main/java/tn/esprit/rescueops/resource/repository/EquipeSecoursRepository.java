package tn.esprit.rescueops.resource.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.resource.domain.EquipeSecours;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EquipeSecoursRepository extends JpaRepository<EquipeSecours, UUID> {

    /** Verrou exclusif. Ordre imposé partout : l'ambulance d'abord, l'équipe ensuite (évite les interblocages). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT e FROM EquipeSecours e WHERE e.id = :id AND e.actif = true")
    Optional<EquipeSecours> verrouiller(@Param("id") UUID id);

    List<EquipeSecours> findByActifTrueOrderByNomAsc();

    Optional<EquipeSecours> findByNom(String nom);
}
