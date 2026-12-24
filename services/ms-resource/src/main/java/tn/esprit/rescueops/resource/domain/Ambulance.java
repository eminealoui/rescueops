package tn.esprit.rescueops.resource.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/**
 * Ambulance du parc. Son statut ne se modifie qu'après avoir verrouillé la ligne
 * (AmbulanceRepository.verrouiller) : c'est ce qui interdit une double réservation (BNF-05).
 */
@Entity
@Table(name = "ambulance")
@Getter
@Setter
public class Ambulance {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @Column(name = "immatriculation", nullable = false, length = 50)
    private String immatriculation;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private TypeAmbulance type;

    @Column(length = 100)
    private String modele;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 30)
    private Disponibilite statut;

    /** Lieu de stationnement lisible (ex. « Base Lac 1 ») ; les coordonnées servent au dispatching. */
    @Column(length = 150)
    private String position;

    private Double latitude;

    private Double longitude;

    @OneToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "equipe_id")
    private EquipeSecours equipe;

    /** false = retirée du parc (suppression logique : l'historique reste consultable). */
    @Column(nullable = false)
    private boolean actif = true;

    @Column(name = "cree_par", nullable = false, length = 36)
    private String creePar;

    @Column(name = "cree_le", nullable = false)
    private Instant creeLe;

    @Version
    private long version;
}
