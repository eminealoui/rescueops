package tn.esprit.rescueops.resource.repository;

import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import tn.esprit.rescueops.resource.domain.Reservation;
import tn.esprit.rescueops.resource.domain.StatutReservation;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface ReservationRepository extends JpaRepository<Reservation, UUID> {

    /**
     * Lecture verrouillante : elle renvoie la dernière version validée, même si la transaction a déjà lu la base
     * avant d'obtenir le verrou de l'ambulance (isolation REPEATABLE READ de MySQL).
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT r FROM Reservation r WHERE r.ambulance.id = :ambulanceId AND r.statut = :statut")
    Optional<Reservation> verrouillerParStatut(@Param("ambulanceId") UUID ambulanceId, @Param("statut") StatutReservation statut);

    @Query("SELECT r.ambulance.id FROM Reservation r WHERE r.missionId = :missionId AND r.statut = :statut")
    List<UUID> ambulancesDeLaMission(@Param("missionId") UUID missionId, @Param("statut") StatutReservation statut);

    @Query("""
            SELECT r FROM Reservation r JOIN FETCH r.ambulance a LEFT JOIN FETCH a.equipe
            WHERE (:ambulanceId IS NULL OR r.ambulance.id = :ambulanceId) AND (:statut IS NULL OR r.statut = :statut)
            ORDER BY r.reserveeLe DESC
            """)
    List<Reservation> historique(@Param("ambulanceId") UUID ambulanceId, @Param("statut") StatutReservation statut, Limit limite);
}
