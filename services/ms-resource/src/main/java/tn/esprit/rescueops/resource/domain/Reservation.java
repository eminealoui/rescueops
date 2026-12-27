package tn.esprit.rescueops.resource.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** Réservation d'une ambulance (BF-06). Les réservations closes forment l'historique d'utilisation. */
@Entity
@Table(name = "reservation")
@Getter
@Setter
public class Reservation {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ambulance_id", nullable = false)
    private Ambulance ambulance;

    /** Mission de ms-intervention, si elle est connue. */
    @Column(name = "mission_id")
    private UUID missionId;

    /** Incident de ms-emergency, s'il est connu. */
    @Column(name = "incident_id", length = 36)
    private String incidentId;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    private StatutReservation statut;

    @Column(name = "reservee_par", nullable = false, length = 36)
    private String reserveePar;

    @Column(name = "reservee_le", nullable = false)
    private Instant reserveeLe;

    @Column(name = "liberee_par", length = 36)
    private String libereePar;

    @Column(name = "liberee_le")
    private Instant libereeLe;
}
