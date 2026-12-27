package tn.esprit.rescueops.resource.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.resource.domain.Ambulance;
import tn.esprit.rescueops.resource.domain.Disponibilite;
import tn.esprit.rescueops.resource.domain.TypeAmbulance;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface AmbulanceRepository extends JpaRepository<Ambulance, UUID> {

    /**
     * Verrou exclusif sur la ligne (SELECT ... FOR UPDATE). Toute opération qui dépend du statut commence par là :
     * deux réservations simultanées passent l'une APRÈS l'autre, et la seconde voit l'ambulance déjà prise.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT a FROM Ambulance a WHERE a.id = :id AND a.actif = true")
    Optional<Ambulance> verrouiller(@Param("id") UUID id);

    @Query("SELECT a FROM Ambulance a LEFT JOIN FETCH a.equipe WHERE a.id = :id AND a.actif = true")
    Optional<Ambulance> trouverActive(@Param("id") UUID id);

    @Query("""
            SELECT a FROM Ambulance a LEFT JOIN FETCH a.equipe
            WHERE a.actif = true AND (:statut IS NULL OR a.statut = :statut) AND (:type IS NULL OR a.type = :type)
            ORDER BY a.immatriculation
            """)
    List<Ambulance> rechercher(@Param("statut") Disponibilite statut, @Param("type") TypeAmbulance type);

    @Query("SELECT a FROM Ambulance a WHERE a.equipe IS NOT NULL")
    List<Ambulance> avecEquipe();

    Optional<Ambulance> findByEquipeId(UUID equipeId);

    Optional<Ambulance> findByImmatriculation(String immatriculation);
}
