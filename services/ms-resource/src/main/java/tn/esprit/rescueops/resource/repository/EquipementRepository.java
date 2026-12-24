package tn.esprit.rescueops.resource.repository;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import tn.esprit.rescueops.resource.domain.Equipement;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface EquipementRepository extends JpaRepository<Equipement, UUID> {

    @Query("SELECT e FROM Equipement e LEFT JOIN FETCH e.ambulance ORDER BY e.nom, e.numeroSerie")
    List<Equipement> lister();

    List<Equipement> findByAmbulanceId(UUID ambulanceId);

    List<Equipement> findByAmbulanceIsNotNull();

    Optional<Equipement> findByNumeroSerie(String numeroSerie);
}
