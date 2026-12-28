package tn.esprit.rescueops.resource.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.resource.domain.Maintenance;
import tn.esprit.rescueops.resource.domain.StatutMaintenance;

import java.util.Collection;
import java.util.List;
import java.util.UUID;

public interface MaintenanceRepository extends JpaRepository<Maintenance, UUID> {

    @Query("""
            SELECT m FROM Maintenance m JOIN FETCH m.ambulance
            WHERE (:statut IS NULL OR m.statut = :statut) AND (:ambulanceId IS NULL OR m.ambulance.id = :ambulanceId)
            ORDER BY m.datePrevue DESC
            """)
    List<Maintenance> rechercher(@Param("statut") StatutMaintenance statut, @Param("ambulanceId") UUID ambulanceId);

    List<Maintenance> findByStatutIn(Collection<StatutMaintenance> statuts);

    List<Maintenance> findByAmbulanceIdAndStatutIn(UUID ambulanceId, Collection<StatutMaintenance> statuts);
}
