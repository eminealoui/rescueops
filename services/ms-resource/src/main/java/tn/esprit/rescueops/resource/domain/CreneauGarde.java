package tn.esprit.rescueops.resource.domain;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;
import java.util.UUID;

/** Créneau de garde : l'équipe est mobilisable de debut (inclus) à fin (exclue). */
@Entity
@Table(name = "creneau_garde")
@Getter
@Setter
public class CreneauGarde {

    @Id
    @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "equipe_id", nullable = false)
    private EquipeSecours equipe;

    @Column(nullable = false)
    private Instant debut;

    @Column(nullable = false)
    private Instant fin;
}
