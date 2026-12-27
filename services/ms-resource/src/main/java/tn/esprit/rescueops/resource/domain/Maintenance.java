package tn.esprit.rescueops.resource.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** Maintenance d'une ambulance : planifiée, puis démarrée (véhicule immobilisé), puis terminée. */
@Entity
@Table(name = "maintenance")
@Getter
@Setter
public class Maintenance {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "ambulance_id", nullable = false)
    private Ambulance ambulance;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TypeMaintenance type;

    @Column(length = 500)
    private String description;

    @Column(name = "date_prevue", nullable = false)
    private Instant datePrevue;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private StatutMaintenance statut;

    @Column(name = "demarree_le")
    private Instant demarreeLe;

    @Column(name = "terminee_le")
    private Instant termineeLe;

    @Column(name = "cree_par", nullable = false, length = 36)
    private String creePar;

    @Version
    private long version;
}
